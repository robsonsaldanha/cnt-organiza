import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { contaPagar, lancamento } from "../src/db/schema.js";
import { ambienteDeTeste } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type CP = Record<string, unknown> & { id: string; vencimento: string; status: string };

describe("contas a pagar", () => {
  it("cria no formato do contrato, com valor cifrado no banco", async () => {
    amb.fixarRelogio(new Date("2026-12-15T15:00:00Z"));
    const c = await casal(amb);
    const r = await c.adminApi.post("/contas-pagar", {
      descricao: "Aluguel",
      favorecido: "Imobiliária Central",
      valorCentavos: 180000,
      vencimento: "2026-12-20",
      metodo: "boleto",
    });
    expect(r.statusCode).toBe(201);
    const cp = r.json();
    expect(cp).toEqual({
      id: expect.any(String),
      descricao: "Aluguel",
      favorecido: "Imobiliária Central",
      categoriaId: null,
      valorCentavos: 180000,
      vencimento: "2026-12-20",
      status: "pendente",
      recorrencia: "nenhuma",
      grupoId: null,
      parcelaNumero: null,
      parcelaTotal: null,
      contaId: null,
      metodo: "boleto",
      membroId: c.adminMembroId,
      pagoPorMembroId: null,
      escopo: "familia",
      lancamentoId: null,
      lembreteDias: 2,
      compromissoId: null,
      cartaoId: null,
      faturaMes: null,
      atrasada: false,
    });
    const [crua] = await amb.banco.db.select().from(contaPagar).where(eq(contaPagar.id, cp.id));
    expect(crua!.valorCifrado!.toString("latin1")).not.toContain("180000");
    expect(crua!.descricaoCifrado.toString("latin1")).not.toContain("Aluguel");
  });

  it("recorrência mensal gera 12 meses; parcelas geram N numeradas", async () => {
    const c = await casal(amb);
    const m = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Internet",
        valorCentavos: 9990,
        vencimento: "2026-12-31",
        recorrencia: "mensal",
      })
    ).json();
    const todas = (await c.adminApi.get("/contas-pagar")).json() as CP[];
    const grupo = todas.filter((x) => x.grupoId === m.grupoId);
    expect(grupo).toHaveLength(12);
    expect(grupo.map((x) => x.vencimento).slice(0, 3)).toEqual([
      "2026-12-31",
      "2027-01-31",
      "2027-02-28",
    ]);
    expect((await c.adminApi.get("/contas-pagar?mes=2027-02")).json()).toHaveLength(1);

    const p = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Empréstimo",
        valorCentavos: 50000,
        vencimento: "2027-01-05",
        parcelas: 4,
      })
    ).json();
    expect(p).toMatchObject({ parcelaNumero: 1, parcelaTotal: 4 });
    const parcelas = ((await c.adminApi.get("/contas-pagar")).json() as CP[]).filter(
      (x) => x.grupoId === p.grupoId,
    );
    expect(parcelas.map((x) => x.parcelaNumero)).toEqual([1, 2, 3, 4]);
    expect(
      (
        await c.adminApi.post("/contas-pagar", {
          descricao: "X",
          vencimento: "2027-01-05",
          parcelas: 2,
          recorrencia: "mensal",
        })
      ).statusCode,
    ).toBe(400);
  });

  it("pagar cria o lançamento e marca paga numa transação; pagar de novo → 409", async () => {
    const c = await casal(amb);
    const conta = (
      await c.adminApi.post("/contas", {
        nome: "Caixa",
        tipo: "corrente",
        banco: "caixa",
        conjunta: true,
      })
    ).json();
    const cp = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Luz",
        favorecido: "Companhia de Energia",
        vencimento: "2026-12-12",
      })
    ).json();
    expect(cp.valorCentavos).toBeNull(); // valor a definir
    // Sem valor na conta nem no pedido → 400, e nada é gravado.
    expect((await c.esposaApi.post(`/contas-pagar/${cp.id}/pagar`, {})).statusCode).toBe(400);

    const r = await c.esposaApi.post(`/contas-pagar/${cp.id}/pagar`, {
      valorCentavos: 23456,
      data: "2026-12-11",
      contaId: conta.id,
      metodo: "pix",
    });
    expect(r.statusCode).toBe(200);
    const { contaPagar: paga, lancamento: l } = r.json();
    expect(paga).toMatchObject({ status: "paga", valorCentavos: 23456, lancamentoId: l.id });
    expect(l).toMatchObject({
      tipo: "despesa",
      valorCentavos: 23456,
      data: "2026-12-11",
      descricao: "Luz",
      favorecido: "Companhia de Energia",
      contaId: conta.id,
      metodo: "pix",
      origem: "conta_pagar",
      contaPagarId: cp.id,
      membroId: c.adminMembroId,
      pagoPorMembroId: c.esposa.membroId,
    });

    expect(
      (await c.esposaApi.post(`/contas-pagar/${cp.id}/pagar`, { valorCentavos: 1 })).statusCode,
    ).toBe(409);
    const doGasto = await amb.banco.db
      .select()
      .from(lancamento)
      .where(eq(lancamento.contaPagarId, cp.id));
    expect(doGasto).toHaveLength(1);
    const saldo = (await c.adminApi.get("/contas")).json()[0].saldoCentavos;
    expect(saldo).toBe(-23456);
  });

  it("editar esta ou daqui pra frente no grupo", async () => {
    const c = await casal(amb);
    const m = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Escola",
        valorCentavos: 100000,
        vencimento: "2027-01-10",
        recorrencia: "mensal",
      })
    ).json();
    const grupo = () =>
      (async () =>
        ((await c.adminApi.get("/contas-pagar")).json() as CP[]).filter(
          (x) => x.grupoId === m.grupoId,
        ))();
    const g = await grupo();
    // Só a de março.
    let r = await c.adminApi.patch(`/contas-pagar/${g[2]!.id}?aplicar=esta`, {
      valorCentavos: 120000,
    });
    expect(r.statusCode).toBe(200);
    // De maio em diante.
    r = await c.adminApi.patch(`/contas-pagar/${g[4]!.id}?aplicar=futuras`, {
      valorCentavos: 110000,
      descricao: "Escola (reajuste)",
    });
    expect(r.statusCode).toBe(200);
    const depois = await grupo();
    expect(depois.map((x) => x.valorCentavos)).toEqual([
      100000, 100000, 120000, 100000, 110000, 110000, 110000, 110000, 110000, 110000, 110000,
      110000,
    ]);
    expect(depois[11]!.descricao).toBe("Escola (reajuste)");
    expect(depois[3]!.descricao).toBe("Escola");
    // Mudar a data de maio em diante: as próximas andam junto, um mês depois da outra.
    r = await c.adminApi.patch(`/contas-pagar/${g[4]!.id}?aplicar=futuras`, {
      vencimento: "2027-05-15",
    });
    expect(r.statusCode).toBe(200);
    expect((await grupo()).map((x) => x.vencimento.slice(5))).toEqual([
      "01-10",
      "02-10",
      "03-10",
      "04-10",
      "05-15",
      "06-15",
      "07-15",
      "08-15",
      "09-15",
      "10-15",
      "11-15",
      "12-15",
    ]);
  });

  it("atrasadas, descartar e excluir", async () => {
    amb.fixarRelogio(new Date("2026-12-15T15:00:00Z"));
    const c = await casal(amb);
    const velha = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "IPTU",
        valorCentavos: 5000,
        vencimento: "2026-12-01",
      })
    ).json();
    const nova = (
      await c.adminApi.post("/contas-pagar", { descricao: "Gás", vencimento: "2026-12-20" })
    ).json();
    const atrasadas = (await c.adminApi.get("/contas-pagar/atrasadas")).json() as CP[];
    expect(atrasadas.map((x) => x.id)).toEqual([velha.id]);
    expect(atrasadas[0]!.atrasada).toBe(true);

    const d = await c.adminApi.post(`/contas-pagar/${velha.id}/descartar`);
    expect(d.statusCode).toBe(200);
    expect(d.json().status).toBe("descartada");
    expect((await c.adminApi.get("/contas-pagar/atrasadas")).json()).toHaveLength(0);
    expect((await c.adminApi.post(`/contas-pagar/${velha.id}/pagar`, {})).statusCode).toBe(409);
    expect((await c.adminApi.get("/contas-pagar?status=descartada")).json()).toHaveLength(1);

    expect((await c.adminApi.del(`/contas-pagar/${nova.id}`)).statusCode).toBe(204);
    expect((await c.adminApi.get("/contas-pagar?status=pendente")).json()).toHaveLength(0);
  });

  it("individual: esconde do outro adulto", async () => {
    const c = await casal(amb);
    const cp = (
      await c.esposaApi.post("/contas-pagar", {
        descricao: "Academia",
        valorCentavos: 9900,
        vencimento: "2026-12-20",
        escopo: "individual",
      })
    ).json();
    expect((await c.adminApi.get("/contas-pagar")).json()).toHaveLength(0);
    expect((await c.adminApi.post(`/contas-pagar/${cp.id}/pagar`, {})).statusCode).toBe(404);
    expect((await c.esposaApi.get("/contas-pagar")).json()).toHaveLength(1);
  });
});
