import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lerAuditoria } from "../src/auditoria.js";
import { auditoria, fitnessRegistro } from "../src/db/schema.js";
import { ambienteDeTeste } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const PERFIL = {
  sexo: "feminino",
  nascimento: "1992-01-20",
  alturaCm: 163,
  pesoKg: 64.5,
  atividade: "leve",
  objetivo: "perder",
  ritmo: "moderado",
  experiencia: "iniciante",
  diasSemana: 3,
  minutosTreino: 50,
  local: "academia",
  limitacoes: ["joelho"],
};

const MEDIDA = { data: "2026-12-10", dados: { pesoKg: 64.5, cinturaCm: 78 } };

describe("fitness: perfil", () => {
  it("começa vazio, grava e lê de volta (um por pessoa)", async () => {
    const c = await casal(amb);
    const vazio = await c.esposaApi.get("/fitness/perfil");
    expect(vazio.statusCode).toBe(200);
    expect(vazio.json().dados).toBeNull();

    const r = await c.esposaApi.put("/fitness/perfil", PERFIL);
    expect(r.statusCode).toBe(200);
    const r2 = await c.esposaApi.put("/fitness/perfil", { ...PERFIL, pesoKg: 63 });
    expect(r2.json().id).toBe(r.json().id);

    const lido = await c.esposaApi.get("/fitness/perfil");
    expect(lido.json().dados).toMatchObject({ pesoKg: 63, limitacoes: ["joelho"] });
    const linhas = await amb.banco.db
      .select()
      .from(fitnessRegistro)
      .where(eq(fitnessRegistro.tipo, "perfil"));
    expect(linhas).toHaveLength(1);
  });

  it("meta manual abaixo do piso é recusada (mulher 1.200, homem 1.500)", async () => {
    const c = await casal(amb);
    const r = await c.esposaApi.put("/fitness/perfil", { ...PERFIL, manual: { kcal: 1100 } });
    expect(r.statusCode).toBe(400);
    expect(r.json().erro.mensagem).toContain("1200");
    const h = await c.adminApi.put("/fitness/perfil", {
      ...PERFIL,
      sexo: "masculino",
      manual: { kcal: 1400 },
    });
    expect(h.statusCode).toBe(400);
    const ok = await c.esposaApi.put("/fitness/perfil", { ...PERFIL, manual: { kcal: 1300 } });
    expect(ok.statusCode).toBe(200);
  });

  it("perfil inválido → 400", async () => {
    const c = await casal(amb);
    expect((await c.esposaApi.put("/fitness/perfil", { ...PERFIL, alturaCm: 20 })).statusCode).toBe(
      400,
    );
    expect(
      (await c.esposaApi.put("/fitness/perfil", { ...PERFIL, sexo: "outro" })).statusCode,
    ).toBe(400);
  });
});

describe("fitness: registros", () => {
  it("cria, lista por período, edita e exclui (lógico)", async () => {
    const c = await casal(amb);
    const a = await c.esposaApi.post("/fitness/medida", MEDIDA);
    expect(a.statusCode).toBe(201);
    await c.esposaApi.post("/fitness/medida", { data: "2026-12-17", dados: { pesoKg: 64 } });

    const todos = await c.esposaApi.get("/fitness/medida");
    expect(todos.json()).toHaveLength(2);
    expect(todos.json()[0].data).toBe("2026-12-17"); // mais recente primeiro
    const periodo = await c.esposaApi.get("/fitness/medida?de=2026-12-01&ate=2026-12-15");
    expect(periodo.json()).toHaveLength(1);

    const id = a.json().id as string;
    const e = await c.esposaApi.put(`/fitness/medida/${id}`, {
      dados: { pesoKg: 64.2, cinturaCm: 77 },
    });
    expect(e.statusCode).toBe(200);
    expect(e.json().data).toBe("2026-12-10");
    expect((await c.esposaApi.get(`/fitness/medida/${id}`)).json().dados.cinturaCm).toBe(77);

    expect((await c.esposaApi.del(`/fitness/medida/${id}`)).statusCode).toBe(204);
    expect((await c.esposaApi.get(`/fitness/medida/${id}`)).statusCode).toBe(404);
    const [linha] = await amb.banco.db
      .select()
      .from(fitnessRegistro)
      .where(eq(fitnessRegistro.id, id));
    expect(linha?.excluidoEm).not.toBeNull(); // nada é apagado de verdade
  });

  it("valida o conteúdo de cada tipo e exige data onde precisa", async () => {
    const c = await casal(amb);
    expect((await c.esposaApi.post("/fitness/medida", { dados: { pesoKg: 60 } })).statusCode).toBe(
      400,
    );
    expect(
      (await c.esposaApi.post("/fitness/medida", { data: "2026-12-10", dados: {} })).statusCode,
    ).toBe(400);
    expect(
      (await c.esposaApi.post("/fitness/ficha", { dados: { nome: "A", dias: [] } })).statusCode,
    ).toBe(400);
    expect((await c.esposaApi.post("/fitness/perfil", { dados: PERFIL })).statusCode).toBe(404);
    expect((await c.esposaApi.post("/fitness/qualquer", { dados: {} })).statusCode).toBe(404);
  });

  it("água: um registro por dia, regravado", async () => {
    const c = await casal(amb);
    expect((await c.esposaApi.put("/fitness/agua/2026-12-17", { ml: 250 })).statusCode).toBe(200);
    expect((await c.esposaApi.put("/fitness/agua/2026-12-17", { ml: 750 })).statusCode).toBe(200);
    const lista = (await c.esposaApi.get("/fitness/agua?de=2026-12-17&ate=2026-12-17")).json();
    expect(lista).toHaveLength(1);
    expect(lista[0].dados.ml).toBe(750);
    expect((await c.esposaApi.put("/fitness/agua/2026-02-30", { ml: 1 })).statusCode).toBe(400);
  });

  it("o conteúdo fica cifrado no banco (nada de saúde em claro)", async () => {
    const c = await casal(amb);
    await c.esposaApi.put("/fitness/perfil", PERFIL);
    await c.esposaApi.post("/fitness/medida", MEDIDA);
    const linhas = await amb.banco.db.select().from(fitnessRegistro);
    expect(linhas.length).toBe(2);
    for (const l of linhas) {
      const bruto = l.dadosCifrado.toString("latin1");
      expect(bruto).not.toContain("64.5");
      expect(bruto).not.toContain("feminino");
      expect(bruto).not.toContain("joelho");
    }
  });

  it("toda escrita é auditada, sem o conteúdo de saúde", async () => {
    const c = await casal(amb);
    const r = await c.esposaApi.post("/fitness/medida", MEDIDA);
    const chave = await amb.ctx.chaves.daFamilia(c.familiaId);
    const ev = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.entidade, "fitness_registro"), eq(auditoria.acao, "incluir")));
    expect(ev).toHaveLength(1);
    const lido = lerAuditoria(chave, ev[0]!);
    expect(lido.entidadeId).toBe(r.json().id);
    expect(lido.depois).toEqual({ tipo: "medida" });
  });
});

describe("fitness: só a própria pessoa vê", () => {
  it("cada pessoa lista só os próprios registros", async () => {
    const c = await casal(amb);
    await c.esposaApi.post("/fitness/medida", MEDIDA);
    await c.adminApi.post("/fitness/medida", { data: "2026-12-10", dados: { pesoKg: 90 } });
    const dela = (await c.esposaApi.get("/fitness/medida")).json();
    const dele = (await c.adminApi.get("/fitness/medida")).json();
    expect(dela).toHaveLength(1);
    expect(dele).toHaveLength(1);
    expect(dela[0].dados.pesoKg).toBe(64.5);
    expect(dele[0].dados.pesoKg).toBe(90);
  });

  it("o admin da família não lê, edita nem exclui registro da esposa (404)", async () => {
    const c = await casal(amb);
    const id = (await c.esposaApi.post("/fitness/medida", MEDIDA)).json().id as string;
    expect((await c.adminApi.get(`/fitness/medida/${id}`)).statusCode).toBe(404);
    expect(
      (await c.adminApi.put(`/fitness/medida/${id}`, { dados: { pesoKg: 1 } })).statusCode,
    ).toBe(404);
    expect((await c.adminApi.del(`/fitness/medida/${id}`)).statusCode).toBe(404);
    expect((await c.esposaApi.get(`/fitness/medida/${id}`)).json().dados.pesoKg).toBe(64.5);
  });

  it("pedir os dados de outra pessoa com ?membro= → 403 (inclusive o admin)", async () => {
    const c = await casal(amb);
    await c.esposaApi.put("/fitness/perfil", PERFIL);
    const m = c.esposa.membroId as string;
    expect((await c.adminApi.get(`/fitness/perfil?membro=${m}`)).statusCode).toBe(403);
    expect((await c.adminApi.get(`/fitness/medida?membro=${m}`)).statusCode).toBe(403);
    // A própria pessoa pode passar o próprio id.
    expect((await c.esposaApi.get(`/fitness/perfil?membro=${m}`)).statusCode).toBe(200);
  });

  it("outra família não acessa (403)", async () => {
    const c = await casal(amb, "a");
    const outra = await casal(amb, "b");
    const id = (await c.esposaApi.post("/fitness/medida", MEDIDA)).json().id as string;
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${c.familiaId}/fitness/medida/${id}`,
      headers: { authorization: `Bearer ${outra.admin}` },
    });
    expect(r.statusCode).toBe(403);
  });

  it("sem login → 401", async () => {
    const c = await casal(amb);
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${c.familiaId}/fitness/perfil`,
    });
    expect(r.statusCode).toBe(401);
  });

  it("a conta dev só lê, com ?membro=, e o acesso é auditado", async () => {
    const c = await casal(amb);
    await c.esposaApi.put("/fitness/perfil", PERFIL);
    const m = c.esposa.membroId as string;
    expect((await c.devApi.get("/fitness/perfil")).statusCode).toBe(400);
    const r = await c.devApi.get(`/fitness/perfil?membro=${m}`);
    expect(r.statusCode).toBe(200);
    expect(r.json().dados.sexo).toBe("feminino");
    expect((await c.devApi.put("/fitness/perfil", PERFIL)).statusCode).toBe(403);
    expect((await c.devApi.post("/fitness/medida", MEDIDA)).statusCode).toBe(403);
    const ev = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.acao, "acesso_dev"), eq(auditoria.familiaId, c.familiaId)));
    expect(ev.length).toBeGreaterThanOrEqual(2);
  });
});
