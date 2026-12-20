import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, conta } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { api, casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type Api = ReturnType<typeof api>;

async function criarConta(cli: Api, corpo: Record<string, unknown>) {
  const r = await cli.post("/contas", { banco: "nubank", tipo: "corrente", ...corpo });
  if (r.statusCode !== 201) throw new Error(`criar conta: ${r.statusCode} ${r.body}`);
  return r.json();
}

describe("contas", () => {
  it("cria conta com o formato do contrato e valores cifrados no banco", async () => {
    const c = await casal(amb);
    const nova = await criarConta(c.adminApi, {
      nome: "Conta Nubank",
      saldoInicialCentavos: 98765,
    });
    expect(nova).toEqual({
      id: expect.any(String),
      nome: "Conta Nubank",
      tipo: "corrente",
      banco: "nubank",
      conjunta: false,
      donoMembroId: c.adminMembroId,
      saldoInicialCentavos: 98765,
      saldoCentavos: 98765,
      limiteCentavos: null,
      diaFechamento: null,
      diaVencimento: null,
      contaVinculadaId: null,
      faturaInicialCentavos: null,
      faturaInicialVencimento: null,
      usadoNoMesCentavos: null,
      repasses: [],
      faturasPrevistas: [],
      faturas: [],
      parcial: false,
    });
    const [crua] = await amb.banco.db.select().from(conta).where(eq(conta.id, nova.id));
    expect(crua!.nomeCifrado.toString("latin1")).not.toContain("Nubank");
    expect(crua!.saldoInicialCifrado.toString("latin1")).not.toContain("98765");
    const [ev] = await amb.banco.db
      .select()
      .from(auditoria)
      .where(eq(auditoria.entidadeId, nova.id));
    expect(ev!.acao).toBe("incluir");
  });

  it("conta pessoal só aparece para o dono e para quem podeVer o dono", async () => {
    const c = await casal(amb);
    const daEsposa = await criarConta(c.esposaApi, { nome: "Conta dela" });
    expect((await c.adminApi.get("/contas")).json()).toHaveLength(0);
    expect((await c.adminApi.patch(`/contas/${daEsposa.id}`, { nome: "x" })).statusCode).toBe(404);

    const v = await amb.app.inject({
      method: "PUT",
      url: `/api/familias/${c.familiaId}/visibilidade`,
      headers: auth(c.admin),
      payload: { quemVe: c.adminMembroId, quemEVisto: c.esposa.membroId, permitido: true },
    });
    expect(v.statusCode).toBe(200);
    const lista = (await c.adminApi.get("/contas")).json();
    expect(lista.map((x: { id: string }) => x.id)).toEqual([daEsposa.id]);
  });

  it("conjunta: só admin cria e todos veem", async () => {
    const c = await casal(amb);
    expect(
      (
        await c.esposaApi.post("/contas", {
          nome: "Casa",
          tipo: "corrente",
          banco: "itau",
          conjunta: true,
        })
      ).statusCode,
    ).toBe(403);
    const conj = await criarConta(c.adminApi, { nome: "Casa", banco: "itau", conjunta: true });
    expect((await c.esposaApi.get("/contas")).json()[0].id).toBe(conj.id);
    // Esposa vê, mas não é dona nem admin: não edita.
    expect((await c.esposaApi.patch(`/contas/${conj.id}`, { nome: "x" })).statusCode).toBe(403);
  });

  it("saldo = inicial + receitas − despesas ± transferências (excluídos não contam)", async () => {
    const c = await casal(amb);
    const corrente = await criarConta(c.adminApi, {
      nome: "Corrente",
      saldoInicialCentavos: 100000,
    });
    const poupanca = await criarConta(c.adminApi, { nome: "Poupança", tipo: "poupanca" });
    const lanc = (corpo: Record<string, unknown>) =>
      c.adminApi.post("/lancamentos", { data: "2026-12-10", ...corpo });
    await lanc({ tipo: "receita", valorCentavos: 50000, contaId: corrente.id });
    await lanc({ tipo: "despesa", valorCentavos: 20000, contaId: corrente.id });
    await lanc({
      tipo: "transferencia",
      valorCentavos: 30000,
      contaId: corrente.id,
      contaDestinoId: poupanca.id,
    });
    const apagado = (
      await lanc({ tipo: "despesa", valorCentavos: 99999, contaId: corrente.id })
    ).json();
    await c.adminApi.del(`/lancamentos/${apagado.id}`);

    const lista = (await c.adminApi.get("/contas")).json();
    const saldo = (id: string) => lista.find((x: { id: string }) => x.id === id).saldoCentavos;
    expect(saldo(corrente.id)).toBe(100000 + 50000 - 20000 - 30000);
    expect(saldo(poupanca.id)).toBe(30000);
  });

  it("cartão: limite, uso do mês e repasses (só dono ou admin define)", async () => {
    amb.fixarRelogio(new Date("2026-12-15T15:00:00Z"));
    const c = await casal(amb);
    const cartao = await criarConta(c.adminApi, {
      nome: "Cartão Nubank",
      tipo: "cartao_credito",
      limiteCentavos: 500000,
      diaFechamento: 3,
      diaVencimento: 10,
    });
    expect(cartao).toMatchObject({
      limiteCentavos: 500000,
      diaFechamento: 3,
      diaVencimento: 10,
      usadoNoMesCentavos: 0,
      repasses: [],
      parcial: false,
    });
    expect(
      (
        await c.esposaApi.put(`/contas/${cartao.id}/repasses`, [
          { membroId: c.esposa.membroId, limiteCentavos: 100 },
        ])
      ).statusCode,
    ).toBe(404); // esposa nem vê o cartão ainda
    const r = await c.adminApi.put(`/contas/${cartao.id}/repasses`, [
      { membroId: c.esposa.membroId, limiteCentavos: 80000 },
    ]);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual([{ membroId: c.esposa.membroId, limiteCentavos: 80000 }]);
    // Dono não recebe repasse do próprio cartão.
    expect(
      (
        await c.adminApi.put(`/contas/${cartao.id}/repasses`, [
          { membroId: c.adminMembroId, limiteCentavos: 1 },
        ])
      ).statusCode,
    ).toBe(400);

    await c.esposaApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 12000,
      data: "2026-12-05",
      contaId: cartao.id,
      escopo: "individual",
    });
    await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 3000,
      data: "2026-12-06",
      contaId: cartao.id,
    });
    await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 7000,
      data: "2026-11-30",
      contaId: cartao.id,
    });

    const doAdmin = (await c.adminApi.get("/contas")).json()[0];
    expect(doAdmin.usadoNoMesCentavos).toBe(15000);
    expect(doAdmin.saldoCentavos).toBe(-22000);
    expect(doAdmin.repasses).toEqual([
      { membroId: c.esposa.membroId, limiteCentavos: 80000, usadoNoMesCentavos: 12000 },
    ]);
    // Esposa vê o cartão pelo repasse, mas só o próprio repasse.
    const daEsposa = (await c.esposaApi.get("/contas")).json();
    expect(daEsposa).toHaveLength(1);
    expect(daEsposa[0].repasses).toEqual([
      { membroId: c.esposa.membroId, limiteCentavos: 80000, usadoNoMesCentavos: 12000 },
    ]);
    // Mês informado na consulta.
    const nov = (await c.adminApi.get("/contas?mes=2026-11")).json()[0];
    expect(nov.usadoNoMesCentavos).toBe(7000);

    // Remover o repasse: lista vazia exclui logicamente; esposa deixa de ver.
    expect((await c.adminApi.put(`/contas/${cartao.id}/repasses`, [])).statusCode).toBe(200);
    expect((await c.esposaApi.get("/contas")).json()).toHaveLength(0);
  });

  it("exclusão lógica: some da lista, linha continua no banco", async () => {
    const c = await casal(amb);
    const x = await criarConta(c.esposaApi, { nome: "Carteira", tipo: "carteira", banco: "outro" });
    expect((await c.adminApi.del(`/contas/${x.id}`)).statusCode).toBe(404); // admin não vê
    expect((await c.esposaApi.del(`/contas/${x.id}`)).statusCode).toBe(204);
    expect((await c.esposaApi.get("/contas")).json()).toHaveLength(0);
    const [crua] = await amb.banco.db.select().from(conta).where(eq(conta.id, x.id));
    expect(crua!.excluidoEm).not.toBeNull();
  });

  it("outra família → 403; tipo/banco fora da lista → 400", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    expect((await api(amb, b.admin, a.familiaId).get("/contas")).statusCode).toBe(403);
    expect(
      (await a.adminApi.post("/contas", { nome: "X", tipo: "investimento", banco: "nubank" }))
        .statusCode,
    ).toBe(400);
    expect(
      (await a.adminApi.post("/contas", { nome: "X", tipo: "corrente", banco: "bradesco" }))
        .statusCode,
    ).toBe(400);
  });

  describe("cartão dentro da conta", () => {
    it("cartão vinculado a conta corrente: cria, lista com o vínculo e desfaz", async () => {
      const c = await casal(amb);
      const corrente = await criarConta(c.adminApi, { nome: "Conta Itaú", banco: "itau" });
      const cartao = await criarConta(c.adminApi, {
        nome: "Itaú crédito",
        banco: "itau",
        tipo: "cartao_credito",
        limiteCentavos: 500000,
        diaFechamento: 3,
        diaVencimento: 10,
        contaVinculadaId: corrente.id,
      });
      expect(cartao.contaVinculadaId).toBe(corrente.id);
      const lista = (await c.adminApi.get("/contas")).json() as {
        id: string;
        contaVinculadaId: string | null;
      }[];
      expect(lista.find((x) => x.id === corrente.id)!.contaVinculadaId).toBeNull();
      expect(lista.find((x) => x.id === cartao.id)!.contaVinculadaId).toBe(corrente.id);

      const solto = await c.adminApi.patch(`/contas/${cartao.id}`, { contaVinculadaId: null });
      expect(solto.statusCode).toBe(200);
      expect(solto.json().contaVinculadaId).toBeNull();
      const [ev] = await amb.banco.db
        .select()
        .from(auditoria)
        .where(eq(auditoria.entidadeId, cartao.id));
      expect(ev).toBeTruthy();
    });

    it("recusa vínculo inválido: conta não-cartão, outro cartão, conta invisível ou de outra família", async () => {
      const c = await casal(amb);
      const corrente = await criarConta(c.adminApi, { nome: "Corrente" });
      const outroCartao = await criarConta(c.adminApi, {
        nome: "Outro",
        tipo: "cartao_credito",
      });
      const dela = await criarConta(c.esposaApi, { nome: "Conta dela" });
      // Só cartão pode ter conta vinculada.
      expect(
        (
          await c.adminApi.post("/contas", {
            nome: "Poupança",
            tipo: "poupanca",
            banco: "nubank",
            contaVinculadaId: corrente.id,
          })
        ).statusCode,
      ).toBe(400);
      // Vínculo só com conta (não com outro cartão).
      expect(
        (
          await c.adminApi.post("/contas", {
            nome: "C",
            tipo: "cartao_credito",
            banco: "nubank",
            contaVinculadaId: outroCartao.id,
          })
        ).statusCode,
      ).toBe(400);
      // Conta que a pessoa não vê conta como inexistente.
      expect(
        (
          await c.adminApi.post("/contas", {
            nome: "C",
            tipo: "cartao_credito",
            banco: "nubank",
            contaVinculadaId: dela.id,
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await c.adminApi.post("/contas", {
            nome: "C",
            tipo: "cartao_credito",
            banco: "nubank",
            contaVinculadaId: "00000000-0000-4000-8000-000000000000",
          })
        ).statusCode,
      ).toBe(400);
    });

    it("conta vinculada excluída: o cartão fica solto na lista", async () => {
      const c = await casal(amb);
      const corrente = await criarConta(c.adminApi, { nome: "Corrente" });
      const cartao = await criarConta(c.adminApi, {
        nome: "Crédito",
        tipo: "cartao_credito",
        contaVinculadaId: corrente.id,
      });
      expect((await c.adminApi.del(`/contas/${corrente.id}`)).statusCode).toBe(204);
      const lista = (await c.adminApi.get("/contas")).json() as {
        id: string;
        contaVinculadaId: string | null;
      }[];
      expect(lista.find((x) => x.id === cartao.id)!.contaVinculadaId).toBeNull();
    });
  });
});
