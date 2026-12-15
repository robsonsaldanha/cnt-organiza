import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lerAuditoria } from "../src/auditoria.js";
import { auditoria, categoria } from "../src/db/schema.js";
import { ambienteDeTeste } from "./apoio/app.js";
import { api, casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type Cat = { id: string; nome: string; tipo: string; icone: string; cor: string; ordem: number };

describe("categorias", () => {
  it("família nova já nasce com a lista padrão (12 despesas + 3 receitas)", async () => {
    const c = await casal(amb);
    const r = await c.esposaApi.get("/categorias");
    expect(r.statusCode).toBe(200);
    const lista = r.json() as Cat[];
    expect(lista).toHaveLength(15);
    expect(lista.filter((x) => x.tipo === "despesa").map((x) => x.nome)).toContain(
      "Streaming e assinaturas",
    );
    expect(lista.filter((x) => x.tipo === "receita").map((x) => x.nome)).toEqual([
      "Salário",
      "Extra",
      "Outros",
    ]);
    expect(lista[0]).toMatchObject({ icone: "house", cor: "#007AFF" });
  });

  it("família antiga (sem categorias) recebe a lista padrão no primeiro GET, uma vez só", async () => {
    const c = await casal(amb);
    await amb.banco.db.execute(sql`DELETE FROM categoria`);
    const [a, b] = await Promise.all([
      c.adminApi.get("/categorias"),
      c.esposaApi.get("/categorias"),
    ]);
    expect(a.json()).toHaveLength(15);
    expect(b.json()).toHaveLength(15);
    const [linhas] = (await amb.banco.db.execute(
      sql`SELECT COUNT(*) AS n FROM categoria`,
    )) as unknown as [{ n: number }[]];
    expect(Number(linhas[0]!.n)).toBe(15);
  });

  it("cria, edita e exclui (lógica) com auditoria e nome cifrado no banco", async () => {
    const c = await casal(amb);
    const r = await c.esposaApi.post("/categorias", {
      nome: "Pets",
      tipo: "despesa",
      icone: "pawprint",
      cor: "#FF9500",
    });
    expect(r.statusCode).toBe(201);
    const nova = r.json() as Cat;
    expect(nova).toMatchObject({ nome: "Pets", tipo: "despesa", icone: "pawprint", ordem: 15 });

    const [crua] = await amb.banco.db.select().from(categoria).where(eq(categoria.id, nova.id));
    expect(crua!.nomeCifrado.toString("latin1")).not.toContain("Pets");

    const e = await c.adminApi.patch(`/categorias/${nova.id}`, { nome: "Animais" });
    expect(e.statusCode).toBe(200);
    expect(e.json().nome).toBe("Animais");

    expect((await c.adminApi.del(`/categorias/${nova.id}`)).statusCode).toBe(204);
    const lista = (await c.adminApi.get("/categorias")).json() as Cat[];
    expect(lista.find((x) => x.id === nova.id)).toBeUndefined();
    const [apagada] = await amb.banco.db.select().from(categoria).where(eq(categoria.id, nova.id));
    expect(apagada!.excluidoEm).not.toBeNull();

    const eventos = await amb.banco.db
      .select()
      .from(auditoria)
      .where(eq(auditoria.entidadeId, nova.id));
    const chave = await amb.ctx.chaves.daFamilia(c.familiaId);
    const acoes = eventos.map((x) => lerAuditoria(chave, x));
    expect(acoes.map((x) => x.acao).sort()).toEqual(["editar", "excluir", "incluir"]);
    expect(acoes.find((x) => x.acao === "editar")!.antes).toMatchObject({ nome: "Pets" });
  });

  it("dados inválidos → 400; outra família → 403; categoria de outra família → 404", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    expect((await a.adminApi.post("/categorias", { nome: "", tipo: "despesa" })).statusCode).toBe(
      400,
    );
    expect((await a.adminApi.post("/categorias", { nome: "X", tipo: "outro" })).statusCode).toBe(
      400,
    );
    expect((await api(amb, b.admin, a.familiaId).get("/categorias")).statusCode).toBe(403);
    const daB = ((await b.adminApi.get("/categorias")).json() as Cat[])[0]!;
    expect((await a.adminApi.patch(`/categorias/${daB.id}`, { nome: "Y" })).statusCode).toBe(404);
    expect((await a.adminApi.del(`/categorias/${daB.id}`)).statusCode).toBe(404);
  });
});
