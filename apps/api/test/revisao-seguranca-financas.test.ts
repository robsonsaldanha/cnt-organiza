import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

/** Regressões dos achados da revisão de segurança das fases 3–7. */
const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

async function liberar(c: Awaited<ReturnType<typeof casal>>, quemVe: string, quemEVisto: string) {
  const r = await amb.app.inject({
    method: "PUT",
    url: `/api/familias/${c.familiaId}/visibilidade`,
    headers: auth(c.admin),
    payload: { quemVe, quemEVisto, permitido: true },
  });
  expect(r.statusCode).toBeLessThan(300);
}

describe("revisão de segurança — finanças", () => {
  it("quem só vê (A vê B) não paga conta individual de B; conta da família qualquer um paga", async () => {
    const c = await casal(amb);
    await liberar(c, c.esposa.membroId, c.adminMembroId);
    const individual = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Academia",
        valorCentavos: 9900,
        vencimento: "2026-12-20",
        escopo: "individual",
      })
    ).json();
    expect(
      (await c.esposaApi.get("/contas-pagar?mes=2026-12")).json().map((x: { id: string }) => x.id),
    ).toContain(individual.id);
    expect((await c.esposaApi.post(`/contas-pagar/${individual.id}/pagar`, {})).statusCode).toBe(
      403,
    );

    const familia = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Luz",
        valorCentavos: 15000,
        vencimento: "2026-12-21",
      })
    ).json();
    expect((await c.esposaApi.post(`/contas-pagar/${familia.id}/pagar`, {})).statusCode).toBe(200);
  });

  it("quem usa cartão por repasse vê só o próprio limite e uso, nunca os números do dono", async () => {
    const c = await casal(amb);
    const cartao = (
      await c.adminApi.post("/contas", {
        nome: "Cartão Admin",
        tipo: "cartao_credito",
        banco: "nubank",
        limiteCentavos: 500000,
        diaFechamento: 3,
        diaVencimento: 10,
      })
    ).json();
    await c.adminApi.put(`/contas/${cartao.id}/repasses`, [
      { membroId: c.esposa.membroId, limiteCentavos: 80000 },
    ]);
    await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 120000,
      data: "2026-12-05",
      contaId: cartao.id,
      escopo: "individual",
    });
    await c.esposaApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 3000,
      data: "2026-12-06",
      contaId: cartao.id,
    });

    const vista = (await c.esposaApi.get("/contas?mes=2026-12"))
      .json()
      .find((x: { id: string }) => x.id === cartao.id);
    expect(vista).toMatchObject({
      saldoInicialCentavos: null,
      saldoCentavos: null,
      limiteCentavos: 80000,
      usadoNoMesCentavos: 3000,
    });
    expect(vista.repasses).toEqual([
      { membroId: c.esposa.membroId, limiteCentavos: 80000, usadoNoMesCentavos: 3000 },
    ]);

    const resumo = (await c.esposaApi.get("/resumo?mes=2026-12")).json();
    expect(resumo.faturas.map((f: { contaId: string }) => f.contaId)).not.toContain(cartao.id);
    expect(resumo.contas.map((x: { id: string }) => x.id)).not.toContain(cartao.id);

    const dono = (await c.adminApi.get("/contas?mes=2026-12"))
      .json()
      .find((x: { id: string }) => x.id === cartao.id);
    expect(dono).toMatchObject({ limiteCentavos: 500000, usadoNoMesCentavos: 123000 });
  });

  it("leitura de notificação dos bancos foi removida: não há sugestões a criar nem a confirmar", async () => {
    const c = await casal(amb);
    const r = await c.adminApi.post("/sugestoes", {
      banco: "nubank",
      tipo: "despesa",
      valorCentavos: 2500,
      estabelecimento: "Lanchonete",
      dataHora: "2026-12-14T12:01:00-03:00",
    });
    expect(r.statusCode).toBe(404);
    expect((await c.adminApi.get("/sugestoes")).statusCode).toBe(404);
  });
});
