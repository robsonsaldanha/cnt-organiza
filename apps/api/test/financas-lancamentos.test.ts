import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lerAuditoria } from "../src/auditoria.js";
import { auditoria, lancamento } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { api, casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type L = Record<string, unknown> & { id: string };

async function avisosDe(token: string) {
  return (await amb.app.inject({ method: "GET", url: "/api/avisos", headers: auth(token) })).json();
}

describe("lançamentos", () => {
  it("cria despesa no formato do contrato, lista por mês e cifra no banco", async () => {
    const c = await casal(amb);
    const cats = (await c.adminApi.get("/categorias")).json();
    const conta = (
      await c.adminApi.post("/contas", { nome: "Itaú", tipo: "corrente", banco: "itau" })
    ).json();
    const r = await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 4321,
      data: "2026-12-10",
      descricao: "Compra do mês",
      favorecido: "Supermercado Bom Preço",
      categoriaId: cats[1].id,
      contaId: conta.id,
      metodo: "debito",
    });
    expect(r.statusCode).toBe(201);
    const l = r.json();
    expect(l).toEqual({
      id: expect.any(String),
      tipo: "despesa",
      valorCentavos: 4321,
      data: "2026-12-10",
      descricao: "Compra do mês",
      favorecido: "Supermercado Bom Preço",
      categoriaId: cats[1].id,
      contaId: conta.id,
      contaDestinoId: null,
      escopo: "familia",
      metodo: "debito",
      membroId: c.adminMembroId,
      pagoPorMembroId: null,
      origem: "manual",
      parcelaNumero: null,
      parcelaTotal: null,
      grupoId: null,
      contaPagarId: null,
      criadoEm: expect.any(String),
    });
    const [crua] = await amb.banco.db.select().from(lancamento).where(eq(lancamento.id, l.id));
    expect(crua!.valorCifrado.toString("latin1")).not.toContain("4321");
    expect(crua!.descricaoCifrado!.toString("latin1")).not.toContain("Compra");
    expect(crua!.favorecidoCifrado!.toString("latin1")).not.toContain("Supermercado");

    expect((await c.esposaApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(1);
    expect((await c.esposaApi.get("/lancamentos?mes=2026-11")).json()).toHaveLength(0);
    expect(
      (await c.esposaApi.get(`/lancamentos?mes=2026-12&categoriaId=${cats[0].id}`)).json(),
    ).toHaveLength(0);
    expect(
      (await c.adminApi.get(`/lancamentos?mes=2026-12&contaId=${conta.id}`)).json(),
    ).toHaveLength(1);
    // A conta é pessoal do admin: a esposa vê o gasto da família, mas não filtra pela conta.
    expect((await c.esposaApi.get(`/lancamentos?mes=2026-12&contaId=${conta.id}`)).statusCode).toBe(
      400,
    );
  });

  it("individual fica escondido do outro adulto até ele poder ver", async () => {
    const c = await casal(amb);
    const ind = (
      await c.esposaApi.post("/lancamentos", {
        tipo: "despesa",
        valorCentavos: 1000,
        data: "2026-12-01",
        escopo: "individual",
      })
    ).json();
    await c.esposaApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 2000,
      data: "2026-12-01",
    });
    expect((await c.adminApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(1);
    expect(
      (await c.adminApi.patch(`/lancamentos/${ind.id}`, { valorCentavos: 5 })).statusCode,
    ).toBe(404);
    expect(
      (await c.esposaApi.get("/lancamentos?mes=2026-12&escopo=individual")).json(),
    ).toHaveLength(1);

    await amb.app.inject({
      method: "PUT",
      url: `/api/familias/${c.familiaId}/visibilidade`,
      headers: auth(c.admin),
      payload: { quemVe: c.adminMembroId, quemEVisto: c.esposa.membroId, permitido: true },
    });
    expect((await c.adminApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(2);
    // Dev (suporte) vê tudo, com acesso auditado.
    expect((await c.devApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(2);
  });

  it("parcelas geram o grupo mês a mês (dia ajustado ao fim do mês)", async () => {
    const c = await casal(amb);
    const r = await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 15000,
      data: "2027-01-31",
      descricao: "Geladeira",
      parcelas: 3,
    });
    expect(r.statusCode).toBe(201);
    const primeira = r.json();
    expect(primeira).toMatchObject({ parcelaNumero: 1, parcelaTotal: 3, data: "2027-01-31" });
    expect(primeira.grupoId).toEqual(expect.any(String));
    const fev = (await c.adminApi.get("/lancamentos?mes=2027-02")).json();
    const mar = (await c.adminApi.get("/lancamentos?mes=2027-03")).json();
    expect(fev[0]).toMatchObject({
      parcelaNumero: 2,
      data: "2027-02-28",
      valorCentavos: 15000,
      grupoId: primeira.grupoId,
    });
    expect(mar[0]).toMatchObject({ parcelaNumero: 3, data: "2027-03-31" });
    expect((await c.adminApi.get("/lancamentos?mes=2027-04")).json()).toHaveLength(0);
  });

  it("edição: dono ou admin; outro adulto → 403; auditoria com antes e depois", async () => {
    const c = await casal(amb);
    const l = (
      await c.adminApi.post("/lancamentos", {
        tipo: "despesa",
        valorCentavos: 1000,
        data: "2026-12-01",
        descricao: "Padaria",
      })
    ).json();
    expect((await c.esposaApi.patch(`/lancamentos/${l.id}`, { valorCentavos: 1 })).statusCode).toBe(
      403,
    );
    expect((await c.esposaApi.del(`/lancamentos/${l.id}`)).statusCode).toBe(403);
    const e = await c.adminApi.patch(`/lancamentos/${l.id}`, {
      valorCentavos: 1250,
      descricao: "Padaria e café",
    });
    expect(e.statusCode).toBe(200);
    expect(e.json()).toMatchObject({ valorCentavos: 1250, descricao: "Padaria e café" });

    const chave = await amb.ctx.chaves.daFamilia(c.familiaId);
    const evs = (
      await amb.banco.db.select().from(auditoria).where(eq(auditoria.entidadeId, l.id))
    ).map((x) => lerAuditoria(chave, x));
    const ed = evs.find((x) => x.acao === "editar")!;
    expect(ed.antes).toMatchObject({ valorCentavos: 1000, descricao: "Padaria" });
    expect(ed.depois).toMatchObject({ valorCentavos: 1250 });
  });

  it("exclusão lógica: some da lista, fica no banco e é auditada", async () => {
    const c = await casal(amb);
    const l = (
      await c.esposaApi.post("/lancamentos", {
        tipo: "receita",
        valorCentavos: 9,
        data: "2026-12-01",
      })
    ).json();
    expect((await c.esposaApi.del(`/lancamentos/${l.id}`)).statusCode).toBe(204);
    expect((await c.esposaApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(0);
    const [crua] = await amb.banco.db.select().from(lancamento).where(eq(lancamento.id, l.id));
    expect(crua!.excluidoEm).not.toBeNull();
    const evs = await amb.banco.db.select().from(auditoria).where(eq(auditoria.entidadeId, l.id));
    expect(evs.map((x) => x.acao)).toContain("excluir");
    expect((await c.esposaApi.del(`/lancamentos/${l.id}`)).statusCode).toBe(404);
  });

  it("validações: transferência, valores inteiros, conta de outra família, outra família", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    const contaB = (
      await b.adminApi.post("/contas", { nome: "B", tipo: "corrente", banco: "c6" })
    ).json();
    const base = { tipo: "despesa", valorCentavos: 100, data: "2026-12-01" };
    expect(
      (await a.adminApi.post("/lancamentos", { ...base, valorCentavos: 10.5 })).statusCode,
    ).toBe(400);
    expect((await a.adminApi.post("/lancamentos", { ...base, valorCentavos: 0 })).statusCode).toBe(
      400,
    );
    expect(
      (await a.adminApi.post("/lancamentos", { ...base, data: "2026-02-30" })).statusCode,
    ).toBe(400);
    expect((await a.adminApi.post("/lancamentos", { ...base, metodo: "cheque" })).statusCode).toBe(
      400,
    );
    expect(
      (await a.adminApi.post("/lancamentos", { ...base, tipo: "transferencia" })).statusCode,
    ).toBe(400);
    expect(
      (await a.adminApi.post("/lancamentos", { ...base, contaId: contaB.id })).statusCode,
    ).toBe(400);
    expect((await api(amb, b.admin, a.familiaId).post("/lancamentos", base)).statusCode).toBe(403);
    // Adulto não lança em nome de outro membro; admin pode.
    expect(
      (await a.esposaApi.post("/lancamentos", { ...base, membroId: a.adminMembroId })).statusCode,
    ).toBe(403);
    const r = await a.adminApi.post("/lancamentos", { ...base, membroId: a.esposa.membroId });
    expect(r.json().membroId).toBe(a.esposa.membroId);
  });

  it("alerta de limite: despesa que estoura o repasse avisa o membro e os admins", async () => {
    const c = await casal(amb);
    const cartao = (
      await c.adminApi.post("/contas", {
        nome: "Cartão Roxo",
        tipo: "cartao_credito",
        banco: "nubank",
        limiteCentavos: 1000000,
      })
    ).json();
    await c.adminApi.put(`/contas/${cartao.id}/repasses`, [
      { membroId: c.esposa.membroId, limiteCentavos: 10000 },
    ]);
    const compra = (v: number) =>
      c.esposaApi.post("/lancamentos", {
        tipo: "despesa",
        valorCentavos: v,
        data: "2026-12-10",
        contaId: cartao.id,
        metodo: "credito",
      });
    expect((await compra(8000)).statusCode).toBe(201);
    expect((await avisosDe(c.esposa.token)).length).toBe(0);
    expect((await compra(3000)).statusCode).toBe(201); // não bloqueia
    const daEsposa = await avisosDe(c.esposa.token);
    expect(daEsposa).toHaveLength(1);
    expect(daEsposa[0].tipo).toBe("limite_cartao");
    expect(daEsposa[0].texto).toContain("Cartão Roxo");
    const doAdmin = (await avisosDe(c.admin)).filter(
      (a: { tipo: string }) => a.tipo === "limite_cartao",
    );
    expect(doAdmin).toHaveLength(1);
    // Compra do dono no próprio cartão não gera alerta de repasse.
    await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 999999,
      data: "2026-12-10",
      contaId: cartao.id,
    });
    expect((await avisosDe(c.esposa.token)).length).toBe(1);
  });

  it("lista vazia de outro mês e mês inválido → 400", async () => {
    const c = await casal(amb);
    expect((await c.adminApi.get("/lancamentos?mes=2026-13")).statusCode).toBe(400);
    expect(((await c.adminApi.get("/lancamentos?mes=2020-01")).json() as L[]).length).toBe(0);
  });
});
