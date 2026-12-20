import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { conta, contaPagar } from "../src/db/schema.js";
import { vencimentoDaFatura } from "../src/modulos/financas/faturas.js";
import { valoresDasParcelas } from "../src/modulos/financas/lancamentos.js";
import { ambienteDeTeste } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type CP = { id: string; vencimento: string; status: string; valorCentavos: number | null } & {
  cartaoId: string | null;
  faturaMes: string | null;
  descricao: string;
};

describe("regras da fatura", () => {
  it("compra cai na fatura pelo dia de fechamento", () => {
    // Fecha dia 3, vence dia 10.
    expect(vencimentoDaFatura("2027-01-03", 3, 10)).toBe("2027-01-10");
    expect(vencimentoDaFatura("2027-01-04", 3, 10)).toBe("2027-02-10");
    // Fecha dia 25, vence dia 5 do mês seguinte.
    expect(vencimentoDaFatura("2027-01-20", 25, 5)).toBe("2027-02-05");
    expect(vencimentoDaFatura("2027-01-26", 25, 5)).toBe("2027-03-05");
    // Dia 31 em fevereiro: fecha no último dia; vencimento 31 vira o último dia do mês.
    expect(vencimentoDaFatura("2027-02-28", 31, 10)).toBe("2027-03-10");
    expect(vencimentoDaFatura("2027-01-10", 5, 31)).toBe("2027-02-28");
    // Sem fechamento: 7 dias antes do vencimento.
    expect(vencimentoDaFatura("2027-01-03", null, 10)).toBe("2027-01-10");
    expect(vencimentoDaFatura("2027-01-04", null, 10)).toBe("2027-02-10");
    // Virada de ano.
    expect(vencimentoDaFatura("2026-12-20", 3, 10)).toBe("2027-01-10");
  });

  it("valor total dividido: centavos que sobram vão na 1ª parcela", () => {
    expect(valoresDasParcelas(10000, 3, true)).toEqual([3334, 3333, 3333]);
    expect(valoresDasParcelas(10000, 2, true)).toEqual([5000, 5000]);
    expect(valoresDasParcelas(5000, 2, false)).toEqual([5000, 5000]);
    expect(valoresDasParcelas(999, 1, true)).toEqual([999]);
  });
});

describe("faturas do cartão", () => {
  async function cenario() {
    amb.fixarRelogio(new Date("2026-12-15T15:00:00Z"));
    const c = await casal(amb);
    const corrente = (
      await c.adminApi.post("/contas", {
        nome: "Conta",
        banco: "nubank",
        tipo: "corrente",
        saldoInicialCentavos: 0,
      })
    ).json();
    const cartao = (
      await c.adminApi.post("/contas", {
        nome: "Nubank",
        banco: "nubank",
        tipo: "cartao_credito",
        diaFechamento: 3,
        diaVencimento: 10,
        faturaInicialCentavos: 70000,
        faturaInicialVencimento: "2026-12-10",
      })
    ).json();
    const compra = (corpo: Record<string, unknown>) =>
      c.adminApi.post("/lancamentos", {
        tipo: "despesa",
        contaId: cartao.id,
        data: "2026-12-15",
        ...corpo,
      });
    const faturas = async () =>
      ((await c.adminApi.get("/contas-pagar")).json() as CP[]).filter((f) => f.cartaoId);
    return { c, corrente, cartao, compra, faturas };
  }

  it("compras e fatura inicial viram faturas a pagar, mês a mês, e acompanham as edições", async () => {
    const { c, cartao, compra, faturas } = await cenario();
    expect(cartao.faturaInicialCentavos).toBe(70000);
    expect(cartao.faturaInicialVencimento).toBe("2026-12-10");
    const [crua] = await amb.banco.db.select().from(conta).where(eq(conta.id, cartao.id));
    expect(crua!.faturaInicialCifrado!.toString("latin1")).not.toContain("70000");

    // R$ 50 antes do fechamento (entra na fatura de dezembro) e R$ 300 em 3× (total).
    expect((await compra({ valorCentavos: 5000, data: "2026-12-02" })).statusCode).toBe(201);
    const r = await compra({ valorCentavos: 30001, parcelas: 3, valorE: "total" });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ valorCentavos: 10001, parcelaNumero: 1, parcelaTotal: 3 });

    let fs = await faturas();
    expect(fs.map((f) => [f.vencimento, f.valorCentavos, f.status, f.faturaMes])).toEqual([
      ["2026-12-10", 75000, "pendente", "2026-12"],
      ["2027-01-10", 10001, "pendente", "2027-01"],
      ["2027-02-10", 10000, "pendente", "2027-02"],
      ["2027-03-10", 10000, "pendente", "2027-03"],
    ]);
    expect(fs[0]!.descricao).toBe("Fatura Nubank");

    // Editar a 2ª parcela (jan, fatura de fev) muda a fatura; excluir a 3ª descarta a de março.
    const lancs = (await c.adminApi.get("/lancamentos?mes=2027-01")).json() as { id: string }[];
    await c.adminApi.patch(`/lancamentos/${lancs[0]!.id}`, { valorCentavos: 12000 });
    const marco = (await c.adminApi.get("/lancamentos?mes=2027-02")).json() as { id: string }[];
    await c.adminApi.del(`/lancamentos/${marco[0]!.id}`);
    // Estorno no cartão (20/12, fatura de jan) abate da fatura.
    await compra({ tipo: "receita", valorCentavos: 2000, data: "2026-12-20" });
    fs = await faturas();
    expect(fs.map((f) => [f.faturaMes, f.valorCentavos, f.status])).toEqual([
      ["2026-12", 75000, "pendente"],
      ["2027-01", 8001, "pendente"],
      ["2027-02", 12000, "pendente"],
      ["2027-03", 0, "descartada"],
    ]);
    // Uma fatura por cartão e mês, mesmo com várias leituras.
    await Promise.all([faturas(), faturas(), faturas()]);
    const linhas = await amb.banco.db
      .select()
      .from(contaPagar)
      .where(eq(contaPagar.cartaoId, cartao.id));
    expect(linhas).toHaveLength(4);
    expect(linhas[0]!.valorCifrado!.toString("latin1")).not.toContain("75000");
  });

  it("fatura não se edita à mão; pagar é transferência e pode deixar a conta negativa", async () => {
    const { c, corrente, cartao, compra, faturas } = await cenario();
    await compra({ valorCentavos: 5000, data: "2026-12-02" });
    const [dez] = await faturas();
    expect(
      (await c.adminApi.patch(`/contas-pagar/${dez!.id}`, { valorCentavos: 1 })).statusCode,
    ).toBe(409);
    expect((await c.adminApi.post(`/contas-pagar/${dez!.id}/descartar`, {})).statusCode).toBe(409);
    expect((await c.adminApi.del(`/contas-pagar/${dez!.id}`)).statusCode).toBe(409);

    // Cartão fora de conta: precisa dizer de onde sai.
    expect((await c.adminApi.post(`/contas-pagar/${dez!.id}/pagar`, {})).statusCode).toBe(400);
    const pago = await c.adminApi.post(`/contas-pagar/${dez!.id}/pagar`, { contaId: corrente.id });
    expect(pago.statusCode).toBe(200);
    expect(pago.json().lancamento).toMatchObject({
      tipo: "transferencia",
      valorCentavos: 75000,
      contaId: corrente.id,
      contaDestinoId: cartao.id,
      categoriaId: null,
    });

    // Sem salário ainda: a conta fica negativa; o salário depois acerta.
    const saldo = async () =>
      ((await c.adminApi.get("/contas")).json() as { id: string; saldoCentavos: number }[]).find(
        (x) => x.id === corrente.id,
      )!.saldoCentavos;
    expect(await saldo()).toBe(-75000);
    await c.adminApi.post("/lancamentos", {
      tipo: "receita",
      valorCentavos: 500000,
      data: "2026-12-15",
      contaId: corrente.id,
    });
    expect(await saldo()).toBe(425000);

    // Gasto do mês: só a compra (R$ 50); pagar a fatura não é gasto novo.
    const resumo = (await c.adminApi.get("/resumo?mes=2026-12")).json();
    expect(resumo.familia.saidasCentavos).toBe(5000);

    // Paga fica como está, mesmo com compra nova no mesmo ciclo.
    await compra({ valorCentavos: 100, data: "2026-12-01" });
    const [depois] = await faturas();
    expect(depois).toMatchObject({ status: "paga", valorCentavos: 75000 });
  });

  it("compra antiga: grava só a partir da parcela atual", async () => {
    const { c, compra } = await cenario();
    const r = await compra({ valorCentavos: 10000, parcelas: 10, parcelaInicial: 3 });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ parcelaNumero: 3, parcelaTotal: 10, data: "2026-12-15" });
    const julho = (await c.adminApi.get("/lancamentos?mes=2027-07")).json();
    expect(julho).toMatchObject([{ parcelaNumero: 10, valorCentavos: 10000 }]);
    const agosto = (await c.adminApi.get("/lancamentos?mes=2027-08")).json();
    expect(agosto).toEqual([]);
    expect((await compra({ valorCentavos: 100, parcelas: 2, parcelaInicial: 3 })).statusCode).toBe(
      400,
    );
    expect((await compra({ valorCentavos: 2, parcelas: 3, valorE: "total" })).statusCode).toBe(400);
  });

  it("faturas previstas por mês entram nas faturas, não são gasto e só o dono altera", async () => {
    const { c, cartao, compra, faturas } = await cenario();
    const put = (cli: typeof c.adminApi, corpo: unknown) =>
      cli.put(`/contas/${cartao.id}/faturas-previstas`, corpo);
    const r = await put(c.adminApi, [
      { mes: "2027-02", valorCentavos: 11427 },
      { mes: "2027-01", valorCentavos: 28146 },
    ]);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual([
      { mes: "2027-01", valorCentavos: 28146 },
      { mes: "2027-02", valorCentavos: 11427 },
    ]);
    await compra({ valorCentavos: 1000, data: "2026-12-20" }); // fatura de jan
    expect((await faturas()).map((f) => [f.vencimento, f.valorCentavos])).toEqual([
      ["2026-12-10", 70000],
      ["2027-01-10", 29146],
      ["2027-02-10", 11427],
    ]);
    const contas = (await c.adminApi.get("/contas")).json() as {
      id: string;
      faturasPrevistas: unknown[];
    }[];
    expect(contas.find((x) => x.id === cartao.id)!.faturasPrevistas).toHaveLength(2);
    // O cartão mostra o total de cada fatura (previsto + compras no app).
    expect(
      (contas as unknown as { id: string; faturas: { mes: string; valorCentavos: number }[] }[])
        .find((x) => x.id === cartao.id)!
        .faturas.map((f) => [f.mes, f.valorCentavos]),
    ).toEqual([
      ["2026-12", 70000],
      ["2027-01", 29146],
      ["2027-02", 11427],
    ]);
    // Não é gasto: o resumo de janeiro não tem nada.
    expect((await c.adminApi.get("/resumo?mes=2027-01")).json().familia.saidasCentavos).toBe(0);

    // Trocar a lista tira o mês que saiu (a fatura de fev zera e é descartada).
    await put(c.adminApi, [{ mes: "2027-01", valorCentavos: 100 }]);
    expect((await faturas()).map((f) => [f.faturaMes, f.valorCentavos, f.status])).toEqual([
      ["2026-12", 70000, "pendente"],
      ["2027-01", 1100, "pendente"],
      ["2027-02", 0, "descartada"],
    ]);
    expect(
      (
        await put(c.adminApi, [
          { mes: "2027-01", valorCentavos: 1 },
          { mes: "2027-01", valorCentavos: 2 },
        ])
      ).statusCode,
    ).toBe(400);
    // Esposa não é dona do cartão individual do admin.
    expect((await put(c.esposaApi, [])).statusCode).toBeGreaterThanOrEqual(403);
  });

  it("fatura de cartão individual só aparece para quem vê o dono", async () => {
    const { c, compra, faturas } = await cenario();
    await compra({ valorCentavos: 5000, escopo: "individual" });
    expect((await faturas()).length).toBeGreaterThan(0);
    const daEsposa = ((await c.esposaApi.get("/contas-pagar")).json() as CP[]).filter(
      (f) => f.cartaoId,
    );
    expect(daEsposa).toEqual([]);
  });
});
