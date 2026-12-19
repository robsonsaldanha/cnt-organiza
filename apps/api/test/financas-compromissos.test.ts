import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq as igual } from "drizzle-orm";
import { auditoria, compromisso } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { api, casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type V = {
  id: string;
  vencimento: string;
  status: string;
  valorCentavos: number | null;
  parcelaNumero: number;
  parcelaTotal: number | null;
};
type Detalhe = Record<string, unknown> & {
  ciclo: number;
  precisaValor: boolean;
  vencimentos: (V & { compromissoId: string })[];
  historico: { ciclo: number; valorCentavos: number }[];
};

const relogio = (d: string) => amb.fixarRelogio(new Date(`${d}T15:00:00Z`));

/** Avança o relógio e entra de novo (o token de acesso expira com o tempo). */
async function viajar(c: Awaited<ReturnType<typeof casal>>, d: string) {
  relogio(d);
  c.adminApi = api(amb, await amb.tokenDe("admin-a@exemplo.test"), c.familiaId);
  c.esposaApi = api(amb, await amb.tokenDe("esposa-a@exemplo.test"), c.familiaId);
}

async function criar(api: Awaited<ReturnType<typeof casal>>["adminApi"], corpo: object) {
  const r = await api.post("/compromissos", {
    descricao: "Aluguel",
    valorCentavos: 150000,
    ...corpo,
  });
  expect(r.statusCode, r.body).toBe(201);
  return r.json().id as string;
}

async function detalhe(api: Awaited<ReturnType<typeof casal>>["adminApi"], id: string) {
  const r = await api.get(`/compromissos/${id}`);
  expect(r.statusCode, r.body).toBe(200);
  return r.json() as Detalhe;
}

describe("compromissos", () => {
  it("uma vez gera um vencimento; parcelado gera todos com n/N", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const unico = await detalhe(
      c.adminApi,
      await criar(c.adminApi, { tipo: "unico", inicio: "2027-01-20" }),
    );
    expect(unico.vencimentos).toHaveLength(1);
    const p = await detalhe(
      c.adminApi,
      await criar(c.adminApi, { tipo: "parcelado", parcelas: 3, inicio: "2027-01-31" }),
    );
    expect(p.vencimentos.map((v) => [v.vencimento, v.parcelaNumero, v.parcelaTotal])).toEqual([
      ["2027-01-31", 1, 3],
      ["2027-02-28", 2, 3],
      ["2027-03-31", 3, 3],
    ]);
    expect(p.vencimentos.every((v) => v.valorCentavos === 150000 && v.compromissoId)).toBe(true);
    expect(p.historico).toEqual([{ ciclo: 1, desde: "2027-01-31", valorCentavos: 150000 }]);
  });

  it("parcelado com menos de 2 parcelas é recusado", async () => {
    const c = await casal(amb);
    const r = await c.adminApi.post("/compromissos", {
      descricao: "X",
      tipo: "parcelado",
      parcelas: 1,
      inicio: "2027-01-01",
    });
    expect(r.statusCode).toBe(400);
  });

  it("recorrente sem prazo: gera 12 meses à frente e completa com o tempo, sem duplicar", async () => {
    relogio("2027-01-10");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "recorrente", inicio: "2027-01-31" });
    expect((await detalhe(c.adminApi, id)).vencimentos).toHaveLength(12);
    await viajar(c, "2027-06-10");
    // Leituras simultâneas não duplicam.
    await Promise.all([
      c.adminApi.get("/compromissos"),
      c.adminApi.get("/contas-pagar?mes=2027-06"),
      c.esposaApi.get("/compromissos"),
    ]);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos).toHaveLength(17);
    expect(d.vencimentos.at(-1)!.vencimento).toBe("2028-05-31");
  });

  it("com prazo e reajuste: renova com valor a definir, avisa, e o valor novo preenche", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, {
      tipo: "recorrente",
      parcelas: 12,
      aoTerminar: "reajustar",
      inicio: "2027-01-10",
    });
    await viajar(c, "2027-10-01");
    expect((await detalhe(c.adminApi, id)).ciclo).toBe(1);
    await viajar(c, "2027-10-27");
    const d = await detalhe(c.adminApi, id);
    expect(d.ciclo).toBe(2);
    expect(d.precisaValor).toBe(true);
    expect(d.valorCentavos).toBeNull();
    const ciclo2 = d.vencimentos.filter((v) => v.vencimento >= "2028-01-10");
    expect(ciclo2).toHaveLength(12);
    expect(ciclo2.every((v) => v.valorCentavos === null)).toBe(true);
    expect(
      d.vencimentos
        .filter((v) => v.vencimento < "2028-01-10")
        .every((v) => v.valorCentavos === 150000),
    ).toBe(true);

    const avisos = await amb.app.inject({
      method: "GET",
      url: "/api/avisos",
      headers: auth(await amb.tokenDe("admin-a@exemplo.test")),
    });
    expect(JSON.stringify(avisos.json())).toContain("Aluguel renova em 10/01/2028");

    const r = await c.adminApi.post(`/compromissos/${id}/valor`, { valorCentavos: 165000 });
    expect(r.statusCode, r.body).toBe(200);
    const depois = await detalhe(c.adminApi, id);
    expect(depois.precisaValor).toBe(false);
    expect(
      depois.vencimentos
        .filter((v) => v.vencimento >= "2028-01-10")
        .every((v) => v.valorCentavos === 165000),
    ).toBe(true);
    expect(depois.historico.map((h) => [h.ciclo, h.valorCentavos])).toEqual([
      [1, 150000],
      [2, 165000],
    ]);
  });

  it("renovar sem reajuste repete o valor; vários ciclos atrasados renovam em sequência", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, {
      tipo: "recorrente",
      parcelas: 6,
      aoTerminar: "renovar",
      inicio: "2027-01-10",
    });
    await viajar(c, "2028-08-01");
    const d = await detalhe(c.adminApi, id);
    expect(d.ciclo).toBe(4);
    expect(d.vencimentos).toHaveLength(24);
    expect(d.vencimentos.every((v) => v.valorCentavos === 150000)).toBe(true);
    expect(new Set(d.vencimentos.map((v) => v.vencimento)).size).toBe(24);
  });

  it("editar vale para pendentes de hoje em diante; pago e atrasado não mudam", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "parcelado", parcelas: 3, inicio: "2027-01-10" });
    const [v1] = (await detalhe(c.adminApi, id)).vencimentos;
    expect((await c.adminApi.post(`/contas-pagar/${v1!.id}/pagar`, {})).statusCode).toBe(200);
    await viajar(c, "2027-02-20");
    const r = await c.adminApi.patch(`/compromissos/${id}`, {
      valorCentavos: 99000,
      descricao: "Carro",
    });
    expect(r.statusCode, r.body).toBe(200);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.map((v) => [v.status, v.valorCentavos])).toEqual([
      ["paga", 150000],
      ["pendente", 150000],
      ["pendente", 99000],
    ]);
    expect(d.historico.map((h) => h.valorCentavos)).toEqual([150000, 99000]);
  });

  it("encerrar descarta pendentes futuros e para de gerar; excluir some da lista", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "recorrente", inicio: "2027-01-10" });
    await viajar(c, "2027-03-01");
    expect((await c.adminApi.post(`/compromissos/${id}/encerrar`)).statusCode).toBe(200);
    await viajar(c, "2027-09-01");
    const d = await detalhe(c.adminApi, id);
    expect(d.status).toBe("encerrado");
    expect(d.vencimentos).toHaveLength(12);
    expect(d.vencimentos.filter((v) => v.status === "pendente").map((v) => v.vencimento)).toEqual([
      "2027-01-10",
      "2027-02-10",
    ]);
    expect((await c.adminApi.del(`/compromissos/${id}`)).statusCode).toBe(204);
    expect((await c.adminApi.get("/compromissos")).json()).toEqual([]);
    expect((await c.adminApi.get(`/compromissos/${id}`)).statusCode).toBe(404);
  });

  it("cifrado no banco; outra família não vê; adulta não altera o do admin", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "unico", inicio: "2027-01-20" });
    const [cru] = await amb.banco.db.select().from(compromisso).where(eq(compromisso.id, id));
    expect(cru!.descricaoCifrado.toString("latin1")).not.toContain("Aluguel");
    const outra = await casal(amb, "b");
    const fora = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${c.familiaId}/compromissos/${id}`,
      headers: auth(outra.admin),
    });
    expect(fora.statusCode).toBe(403);
    expect((await c.esposaApi.get(`/compromissos/${id}`)).statusCode).toBe(200);
    expect((await c.esposaApi.patch(`/compromissos/${id}`, { descricao: "x" })).statusCode).toBe(
      403,
    );
    expect((await c.esposaApi.post(`/compromissos/${id}/encerrar`)).statusCode).toBe(403);
  });

  it("leituras simultâneas não registram inclusões fantasmas na auditoria", async () => {
    relogio("2027-01-10");
    const c = await casal(amb);
    await criar(c.adminApi, { tipo: "recorrente", inicio: "2027-01-31" });
    await viajar(c, "2027-06-10");
    await Promise.all([
      c.adminApi.get("/compromissos"),
      c.adminApi.get("/contas-pagar?mes=2027-06"),
      c.adminApi.get("/contas-pagar/atrasadas"),
      c.adminApi.get("/resumo?mes=2027-06"),
    ]);
    const inclusoes = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(igual(auditoria.acao, "incluir"), igual(auditoria.entidade, "conta_pagar")));
    expect(inclusoes).toHaveLength(17);
  });

  it("editar o compromisso só propaga o que mudou (não desfaz ajuste de um vencimento)", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "parcelado", parcelas: 3, inicio: "2027-01-10" });
    const [, v2] = (await detalhe(c.adminApi, id)).vencimentos;
    expect(
      (await c.adminApi.patch(`/contas-pagar/${v2!.id}`, { valorCentavos: 170000 })).statusCode,
    ).toBe(200);
    // O app manda o formulário inteiro: valor igual ao atual não deve sobrescrever.
    const r = await c.adminApi.patch(`/compromissos/${id}`, {
      descricao: "Carro novo",
      valorCentavos: 150000,
      favorecido: null,
      categoriaId: null,
      contaId: null,
      metodo: null,
      escopo: "familia",
    });
    expect(r.statusCode, r.body).toBe(200);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.map((v) => v.valorCentavos)).toEqual([150000, 170000, 150000]);
    expect(d.historico).toHaveLength(1);
  });

  it("valor novo só vale depois de um reajuste e só preenche o período novo", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const luz = await criar(c.adminApi, {
      tipo: "recorrente",
      inicio: "2027-01-10",
      valorCentavos: null,
    });
    expect(
      (await c.adminApi.post(`/compromissos/${luz}/valor`, { valorCentavos: 100 })).statusCode,
    ).toBe(409);
    const id = await criar(c.adminApi, {
      tipo: "recorrente",
      parcelas: 2,
      aoTerminar: "reajustar",
      inicio: "2027-01-10",
      valorCentavos: null,
    });
    await viajar(c, "2027-02-01");
    expect((await detalhe(c.adminApi, id)).ciclo).toBe(2);
    expect(
      (await c.adminApi.post(`/compromissos/${id}/valor`, { valorCentavos: 5000 })).statusCode,
    ).toBe(200);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.map((v) => v.valorCentavos)).toEqual([null, null, 5000, 5000]);
  });

  it("vencimento que virou individual não aparece no detalhe para quem não vê", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "parcelado", parcelas: 2, inicio: "2027-01-10" });
    const [v1] = (await detalhe(c.adminApi, id)).vencimentos;
    expect(
      (await c.adminApi.patch(`/contas-pagar/${v1!.id}`, { escopo: "individual" })).statusCode,
    ).toBe(200);
    const daEsposa = await detalhe(c.esposaApi, id);
    expect(daEsposa.vencimentos.map((v) => v.id)).not.toContain(v1!.id);
  });
});

describe("remarcar a data de um vencimento", () => {
  it("só este: muda um, os outros e os que ainda vão ser criados ficam", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "recorrente", inicio: "2027-01-10" });
    const v = (await detalhe(c.adminApi, id)).vencimentos;
    const r = await c.adminApi.patch(`/contas-pagar/${v[1]!.id}?aplicar=esta`, {
      vencimento: "2027-02-15",
    });
    expect(r.statusCode, r.body).toBe(200);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.slice(0, 3).map((x) => x.vencimento)).toEqual([
      "2027-01-10",
      "2027-02-15",
      "2027-03-10",
    ]);
    expect(d.inicio ?? null).toBeNull(); // âncora não sai na API
  });

  it("esta e as próximas: muda o dia das pendentes seguintes e dos que vão ser criados", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "recorrente", inicio: "2027-01-10" });
    const antes = (await detalhe(c.adminApi, id)).vencimentos;
    expect(antes).toHaveLength(12);
    const r = await c.adminApi.patch(`/contas-pagar/${antes[2]!.id}?aplicar=futuras`, {
      vencimento: "2027-03-31",
      descricao: "Aluguel novo",
    });
    expect(r.statusCode, r.body).toBe(200);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.slice(0, 6).map((x) => x.vencimento)).toEqual([
      "2027-01-10",
      "2027-02-10",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
      "2027-06-30",
    ]);
    // O que ainda vai ser criado segue o dia novo (dia 31, nunca "anda").
    await viajar(c, "2028-03-01");
    const depois = await detalhe(c.adminApi, id);
    expect(depois.vencimentos.map((x) => x.vencimento)).toContain("2028-01-31");
    expect(depois.vencimentos.map((x) => x.vencimento)).not.toContain("2028-01-10");
    // Auditoria do compromisso registra a remarcação.
    const aud = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(igual(auditoria.entidade, "compromisso"), igual(auditoria.entidadeId, id)));
    expect(aud.filter((a) => a.acao === "editar")).toHaveLength(1);
  });

  it("esta e as próximas sem mudar a data não junta tudo no mesmo dia", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "parcelado", parcelas: 4, inicio: "2027-01-10" });
    const v = (await detalhe(c.adminApi, id)).vencimentos;
    const r = await c.adminApi.patch(`/contas-pagar/${v[1]!.id}?aplicar=futuras`, {
      vencimento: v[1]!.vencimento,
      valorCentavos: 99900,
    });
    expect(r.statusCode, r.body).toBe(200);
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.map((x) => [x.vencimento, x.valorCentavos])).toEqual([
      ["2027-01-10", 150000],
      ["2027-02-10", 99900],
      ["2027-03-10", 99900],
      ["2027-04-10", 99900],
    ]);
  });

  it("parcela paga não muda; uma vez remarca o próprio compromisso", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const id = await criar(c.adminApi, { tipo: "parcelado", parcelas: 3, inicio: "2027-01-10" });
    const v = (await detalhe(c.adminApi, id)).vencimentos;
    const pago = await c.adminApi.post(`/contas-pagar/${v[2]!.id}/pagar`, {
      valorCentavos: 150000,
      data: "2027-01-05",
    });
    expect(pago.statusCode, pago.body).toBe(200);
    await c.adminApi.patch(`/contas-pagar/${v[0]!.id}?aplicar=futuras`, {
      vencimento: "2027-01-20",
    });
    const d = await detalhe(c.adminApi, id);
    expect(d.vencimentos.map((x) => [x.parcelaNumero, x.vencimento, x.status])).toEqual([
      [1, "2027-01-20", "pendente"],
      [2, "2027-02-20", "pendente"],
      [3, "2027-03-10", "paga"],
    ]);

    const unico = await criar(c.adminApi, { tipo: "unico", inicio: "2027-02-01" });
    const u = (await detalhe(c.adminApi, unico)).vencimentos[0]!;
    await c.adminApi.patch(`/contas-pagar/${u.id}?aplicar=esta`, { vencimento: "2027-02-12" });
    const du = await detalhe(c.adminApi, unico);
    expect(du.inicioCiclo).toBe("2027-02-12");
    expect(du.vencimentos.map((x) => x.vencimento)).toEqual(["2027-02-12"]);
  });

  it("avulsa repetida: as próximas andam junto, um passo depois da outra", async () => {
    relogio("2027-01-01");
    const c = await casal(amb);
    const r = await c.adminApi.post("/contas-pagar", {
      descricao: "Escola",
      valorCentavos: 50000,
      vencimento: "2027-01-05",
      parcelas: 3,
    });
    expect(r.statusCode, r.body).toBe(201);
    const p = await c.adminApi.patch(`/contas-pagar/${r.json().id}?aplicar=futuras`, {
      vencimento: "2027-01-08",
    });
    expect(p.statusCode, p.body).toBe(200);
    const lista = (await c.adminApi.get("/contas-pagar")).json() as V[];
    expect(lista.map((x) => x.vencimento).sort()).toEqual([
      "2027-01-08",
      "2027-02-08",
      "2027-03-08",
    ]);
  });
});
