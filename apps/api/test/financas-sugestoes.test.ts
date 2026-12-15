import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sugestao } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const notif = {
  banco: "nubank",
  tipo: "despesa",
  valorCentavos: 4590,
  estabelecimento: "Padaria Pão Quente",
  dataHora: "2026-12-14T13:05:00-03:00",
};

describe("sugestões (A confirmar)", () => {
  it("cria no formato do contrato; a mesma notificação em 10 min devolve a mesma (200)", async () => {
    const c = await casal(amb);
    const r = await c.esposaApi.post("/sugestoes", notif);
    expect(r.statusCode).toBe(201);
    const s = r.json();
    expect(s).toEqual({
      id: expect.any(String),
      banco: "nubank",
      tipo: "despesa",
      valorCentavos: 4590,
      estabelecimento: "Padaria Pão Quente",
      dataHora: "2026-12-14T16:05:00.000Z",
      contaId: null,
      status: "pendente",
      membroId: c.esposa.membroId,
      lancamentoId: null,
      contaPagarId: null,
      criadoEm: expect.any(String),
      contaPagarProvavel: null,
    });
    const deNovo = await c.esposaApi.post("/sugestoes", {
      ...notif,
      dataHora: "2026-12-14T13:05:20-03:00",
    });
    expect(deNovo.statusCode).toBe(200);
    expect(deNovo.json().id).toBe(s.id);
    const outra = await c.esposaApi.post("/sugestoes", { ...notif, valorCentavos: 4591 });
    expect(outra.statusCode).toBe(201);
    expect(outra.json().id).not.toBe(s.id);

    const [crua] = await amb.banco.db.select().from(sugestao).where(eq(sugestao.id, s.id));
    expect(crua!.estabelecimentoCifrado.toString("latin1")).not.toContain("Padaria");
    expect(crua!.valorCifrado.toString("latin1")).not.toContain("4590");
    expect((await c.esposaApi.get("/sugestoes/contagem")).json()).toEqual({ pendentes: 2 });
  });

  it("confirmar cria o lançamento (origem notificação) e marca confirmada", async () => {
    const c = await casal(amb);
    const s = (await c.esposaApi.post("/sugestoes", notif)).json();
    const cats = (await c.esposaApi.get("/categorias")).json();
    const r = await c.esposaApi.post(`/sugestoes/${s.id}/confirmar`, {
      categoriaId: cats[0].id,
      descricao: "Café da manhã",
      metodo: "debito",
    });
    expect(r.statusCode).toBe(200);
    const { sugestao: sug, lancamento: l, contaPagar } = r.json();
    expect(contaPagar).toBeNull();
    expect(sug).toMatchObject({ status: "confirmada", lancamentoId: l.id });
    expect(l).toMatchObject({
      tipo: "despesa",
      valorCentavos: 4590,
      data: "2026-12-14",
      favorecido: "Padaria Pão Quente",
      descricao: "Café da manhã",
      categoriaId: cats[0].id,
      origem: "notificacao",
      membroId: c.esposa.membroId,
    });
    expect((await c.esposaApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(1);
    expect((await c.esposaApi.get("/sugestoes/contagem")).json()).toEqual({ pendentes: 0 });
    expect((await c.esposaApi.get("/sugestoes?status=confirmada")).json()).toHaveLength(1);
    expect((await c.esposaApi.post(`/sugestoes/${s.id}/confirmar`, {})).statusCode).toBe(409);
    expect((await c.esposaApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(1);
  });

  it("sugere a conta a pagar provável e confirmar com contaPagarId paga a conta", async () => {
    const c = await casal(amb);
    const cp = (
      await c.adminApi.post("/contas-pagar", {
        descricao: "Internet",
        valorCentavos: 10000,
        vencimento: "2026-12-18",
      })
    ).json();
    const s = (
      await c.esposaApi.post("/sugestoes", {
        ...notif,
        valorCentavos: 10050, // dentro de 1%
        estabelecimento: "Provedor Net",
      })
    ).json();
    expect(s.contaPagarProvavel).toEqual({
      id: cp.id,
      descricao: "Internet",
      valorCentavos: 10000,
      vencimento: "2026-12-18",
    });
    const longe = (
      await c.esposaApi.post("/sugestoes", {
        ...notif,
        valorCentavos: 10000,
        dataHora: "2026-12-01T10:00:00Z",
      })
    ).json();
    expect(longe.contaPagarProvavel).toBeNull(); // 17 dias do vencimento

    const r = await c.esposaApi.post(`/sugestoes/${s.id}/confirmar`, { contaPagarId: cp.id });
    expect(r.statusCode).toBe(200);
    const corpo = r.json();
    expect(corpo.contaPagar).toMatchObject({ id: cp.id, status: "paga", valorCentavos: 10050 });
    expect(corpo.lancamento).toMatchObject({
      origem: "conta_pagar",
      contaPagarId: cp.id,
      valorCentavos: 10050,
      data: "2026-12-14",
    });
    expect(corpo.sugestao).toMatchObject({
      status: "confirmada",
      contaPagarId: cp.id,
      lancamentoId: corpo.lancamento.id,
    });
  });

  it("visibilidade: só quem recebeu; conta conjunta → todos; descartar", async () => {
    const c = await casal(amb);
    const s = (await c.esposaApi.post("/sugestoes", notif)).json();
    expect((await c.adminApi.get("/sugestoes")).json()).toHaveLength(0);
    expect((await c.adminApi.post(`/sugestoes/${s.id}/descartar`)).statusCode).toBe(404);

    const conj = (
      await c.adminApi.post("/contas", {
        nome: "Casa",
        tipo: "corrente",
        banco: "itau",
        conjunta: true,
      })
    ).json();
    const s2 = (
      await c.esposaApi.post("/sugestoes", { ...notif, banco: "itau", contaId: conj.id })
    ).json();
    const doAdmin = (await c.adminApi.get("/sugestoes")).json();
    expect(doAdmin.map((x: { id: string }) => x.id)).toEqual([s2.id]);
    // Admin confirma a sugestão da conta conjunta; o lançamento fica no nome de quem recebeu.
    const conf = await c.adminApi.post(`/sugestoes/${s2.id}/confirmar`, {});
    expect(conf.statusCode).toBe(200);
    expect(conf.json().lancamento.membroId).toBe(c.esposa.membroId);

    const d = await c.esposaApi.post(`/sugestoes/${s.id}/descartar`);
    expect(d.statusCode).toBe(200);
    expect(d.json().status).toBe("descartada");
    expect((await c.esposaApi.post(`/sugestoes/${s.id}/descartar`)).statusCode).toBe(409);
  });

  it("dev não envia notificação; dados inválidos → 400", async () => {
    const c = await casal(amb);
    expect((await c.devApi.post("/sugestoes", notif)).statusCode).toBe(403);
    expect((await c.esposaApi.post("/sugestoes", { ...notif, banco: "inter" })).statusCode).toBe(
      400,
    );
    expect((await c.esposaApi.post("/sugestoes", { ...notif, dataHora: "ontem" })).statusCode).toBe(
      400,
    );
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${c.familiaId}/sugestoes`,
      headers: auth("token-invalido"),
    });
    expect(r.statusCode).toBe(401);
  });
});
