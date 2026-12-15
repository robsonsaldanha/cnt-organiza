import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

describe("resumo do mês", () => {
  it("separa família e individual, ignora transferência e respeita visibilidade", async () => {
    amb.fixarRelogio(new Date("2026-12-15T15:00:00Z"));
    const c = await casal(amb);
    const cats = (await c.adminApi.get("/categorias")).json();
    const mercado = cats.find((x: { nome: string }) => x.nome === "Mercado").id;
    const salario = cats.find((x: { nome: string }) => x.nome === "Salário").id;
    const corrente = (
      await c.adminApi.post("/contas", {
        nome: "Corrente",
        tipo: "corrente",
        banco: "itau",
        saldoInicialCentavos: 1000,
        conjunta: true,
      })
    ).json();
    const poup = (
      await c.adminApi.post("/contas", { nome: "Poupança", tipo: "poupanca", banco: "itau" })
    ).json();
    const cartao = (
      await c.adminApi.post("/contas", {
        nome: "Cartão",
        tipo: "cartao_credito",
        banco: "nubank",
        limiteCentavos: 300000,
        diaVencimento: 10,
      })
    ).json();
    const l = (cli: typeof c.adminApi, corpo: Record<string, unknown>) =>
      cli.post("/lancamentos", { data: "2026-12-05", ...corpo });
    await l(c.adminApi, {
      tipo: "receita",
      valorCentavos: 500000,
      categoriaId: salario,
      contaId: corrente.id,
    });
    await l(c.adminApi, {
      tipo: "despesa",
      valorCentavos: 30000,
      categoriaId: mercado,
      contaId: corrente.id,
    });
    await l(c.adminApi, {
      tipo: "despesa",
      valorCentavos: 20000,
      categoriaId: mercado,
      contaId: cartao.id,
    });
    await l(c.adminApi, {
      tipo: "transferencia",
      valorCentavos: 100000,
      contaId: corrente.id,
      contaDestinoId: poup.id,
    });
    await l(c.adminApi, { tipo: "despesa", valorCentavos: 7000, escopo: "individual" });
    await l(c.esposaApi, { tipo: "despesa", valorCentavos: 9000, escopo: "individual" });
    await l(c.adminApi, { tipo: "despesa", valorCentavos: 1, data: "2026-11-30" }); // outro mês

    await c.adminApi.post("/contas-pagar", {
      descricao: "Condomínio",
      valorCentavos: 80000,
      vencimento: "2026-12-20",
    });
    await c.adminApi.post("/contas-pagar", { descricao: "Água", vencimento: "2026-12-22" });
    await c.adminApi.post("/contas-pagar", {
      descricao: "IPTU",
      valorCentavos: 15000,
      vencimento: "2026-11-10",
    });

    const r = await c.adminApi.get("/resumo?mes=2026-12");
    expect(r.statusCode).toBe(200);
    const res = r.json();
    expect(res.mes).toBe("2026-12");
    expect(res.familia).toEqual({
      entradasCentavos: 500000,
      saidasCentavos: 50000,
      porCategoria: [
        { categoriaId: salario, tipo: "receita", totalCentavos: 500000 },
        { categoriaId: mercado, tipo: "despesa", totalCentavos: 50000 },
      ],
    });
    // Admin não vê o individual da esposa.
    expect(res.individual).toEqual({
      entradasCentavos: 0,
      saidasCentavos: 7000,
      porCategoria: [{ categoriaId: null, tipo: "despesa", totalCentavos: 7000 }],
      porMembro: [{ membroId: c.adminMembroId, entradasCentavos: 0, saidasCentavos: 7000 }],
    });
    expect(res.aPagar).toEqual({ quantidade: 2, totalCentavos: 80000, semValor: 1 });
    expect(res.atrasadas).toEqual({ quantidade: 1, totalCentavos: 15000 });
    expect(res.faturas).toEqual([
      {
        contaId: cartao.id,
        nome: "Cartão",
        totalCentavos: 20000,
        limiteCentavos: 300000,
        diaVencimento: 10,
      },
    ]);
    expect(res.contas).toEqual([
      {
        id: corrente.id,
        nome: "Corrente",
        tipo: "corrente",
        saldoCentavos: 1000 + 500000 - 30000 - 100000,
      },
      { id: poup.id, nome: "Poupança", tipo: "poupanca", saldoCentavos: 100000 },
      { id: cartao.id, nome: "Cartão", tipo: "cartao_credito", saldoCentavos: -20000 },
    ]);

    // Esposa vê só a conta conjunta e o próprio individual.
    const daEsposa = (await c.esposaApi.get("/resumo?mes=2026-12")).json();
    expect(daEsposa.individual.saidasCentavos).toBe(9000);
    expect(daEsposa.contas.map((x: { id: string }) => x.id)).toEqual([corrente.id]);
    expect(daEsposa.faturas).toEqual([]);

    // Sem mês: usa o mês atual (relógio fixado em dezembro).
    const atual = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${c.familiaId}/resumo`,
      headers: auth(c.admin),
    });
    expect(atual.json().mes).toBe("2026-12");
  });
});
