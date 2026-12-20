import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, mercadoProduto } from "../src/db/schema.js";
import { ambienteDeTeste } from "./apoio/app.js";
import { cadastrarAdulto } from "./apoio/familia.js";
import { api, casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type Api = ReturnType<typeof api>;
type Item = {
  id: string;
  texto: string;
  feito: boolean;
  produtoId: string | null;
  quantidade: number | null;
  unidade: string | null;
  responsavelId: string | null;
};
type Tarefa = {
  id: string;
  titulo: string;
  tipo: string;
  status: string;
  responsaveis: string[];
  responsavelId: string | null;
  prazo: string | null;
  itens: Item[];
  podeEditar: boolean;
};
type Cadastro = {
  categorias: { id: string; nome: string }[];
  produtos: { id: string; nome: string; categoriaId: string | null; unidade: string }[];
  listas: { id: string; nome: string; itens: { produtoId: string; quantidade: number }[] }[];
};

async function criar(a: Api, corpo: object): Promise<Tarefa> {
  const r = await a.post("/tarefas", { titulo: "Tarefa", ...corpo });
  expect(r.statusCode, r.body).toBe(201);
  return r.json();
}

async function cadastro(a: Api): Promise<Cadastro> {
  const r = await a.get("/mercado");
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}

describe("tarefas: vários responsáveis", () => {
  it("todos os responsáveis veem e editam; um conclui para todos", async () => {
    const c = await casal(amb);
    const tio = await cadastrarAdulto(amb, c.familiaId, c.admin, "t@exemplo.test", "Tio");
    const tioApi = api(amb, tio.token, c.familiaId);
    const t = await criar(c.adminApi, {
      titulo: "Arrumar a garagem",
      responsaveis: [c.esposa.membroId, tio.membroId, tio.membroId],
    });
    expect(t.responsaveis).toEqual([c.esposa.membroId, tio.membroId]);
    expect(t.responsavelId).toBe(c.esposa.membroId);
    // Individual do Robson, mas os dois responsáveis veem e podem editar.
    for (const quem of [c.esposaApi, tioApi]) {
      const r = await quem.get(`/tarefas/${t.id}`);
      expect(r.statusCode).toBe(200);
      expect((r.json() as Tarefa).podeEditar).toBe(true);
    }
    const filtro = (await c.adminApi.get(`/tarefas?responsavelId=${tio.membroId}`)).json();
    expect((filtro as Tarefa[]).map((x) => x.id)).toEqual([t.id]);
    expect((await tioApi.post(`/tarefas/${t.id}/concluir`)).statusCode).toBe(200);
    const vista = (await c.esposaApi.get(`/tarefas/${t.id}`)).json() as Tarefa;
    expect(vista.status).toBe("concluida");
    // Tirar o tio dos responsáveis: deixa de ver.
    const r = await c.adminApi.patch(`/tarefas/${t.id}`, { responsaveis: [c.esposa.membroId] });
    expect(r.statusCode, r.body).toBe(200);
    expect((await tioApi.get(`/tarefas/${t.id}`)).statusCode).toBe(404);
  });

  it("aceita o responsavelId dos apps antigos e recusa membro de outra família", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    const t = await criar(a.adminApi, { responsavelId: a.esposa.membroId });
    expect(t.responsaveis).toEqual([a.esposa.membroId]);
    const limpo = await a.adminApi.patch(`/tarefas/${t.id}`, { responsavelId: null });
    expect((limpo.json() as Tarefa).responsaveis).toEqual([]);
    const r = await a.adminApi.post("/tarefas", {
      titulo: "x",
      responsaveis: [b.esposa.membroId],
    });
    expect(r.statusCode).toBe(400);
  });
});

describe("tarefas: mercado", () => {
  it("itens com quantidade e quem pega; nome novo entra no cadastro (categoria pelo nome ou Outros)", async () => {
    const c = await casal(amb);
    const t = await criar(c.adminApi, {
      titulo: "Mercado",
      tipo: "mercado",
      prazo: "2026-12-20",
      responsaveis: [c.adminMembroId, c.esposa.membroId],
      itens: [
        { texto: "Leite", quantidade: 6, unidade: "L", responsavelId: c.esposa.membroId },
        "Arroz",
        "Pilha AA",
      ],
    });
    expect(t.tipo).toBe("mercado");
    expect(t.itens.map((i) => [i.texto, i.quantidade, i.unidade, i.responsavelId])).toEqual([
      ["Leite", 6, "L", c.esposa.membroId],
      ["Arroz", 1, "un", null],
      ["Pilha AA", 1, "un", null],
    ]);
    const cad = await cadastro(c.esposaApi);
    expect(cad.categorias.map((x) => x.nome)).toEqual([
      "Hortifrúti",
      "Açougue",
      "Padaria",
      "Laticínios",
      "Mercearia",
      "Bebidas",
      "Limpeza",
      "Higiene",
      "Outros",
    ]);
    const cat = (n: string) => cad.categorias.find((x) => x.nome === n)!.id;
    expect(cad.produtos.map((p) => [p.nome, p.categoriaId])).toEqual([
      ["Arroz", cat("Mercearia")],
      ["Leite", cat("Laticínios")],
      ["Pilha AA", cat("Outros")],
    ]);
    // Mesmo nome com outra grafia reaproveita o produto.
    const r = await c.esposaApi.post(`/tarefas/${t.id}/itens`, { texto: "leíte" });
    expect(r.statusCode, r.body).toBe(201);
    expect((r.json() as Item).produtoId).toBe(t.itens[0]!.produtoId);
    expect((await cadastro(c.adminApi)).produtos).toHaveLength(3);
    // Nome cifrado no banco.
    const [p] = await amb.banco.db
      .select()
      .from(mercadoProduto)
      .where(eq(mercadoProduto.id, t.itens[0]!.produtoId!));
    expect(p!.nomeCifrado.toString("latin1")).not.toContain("Leite");
  });

  it("dividir itens e mudar quantidade é de quem edita; marcar é de quem vê", async () => {
    const c = await casal(amb);
    const tio = await cadastrarAdulto(amb, c.familiaId, c.admin, "t@exemplo.test", "Tio");
    const tioApi = api(amb, tio.token, c.familiaId);
    const t = await criar(c.adminApi, {
      titulo: "Mercado",
      tipo: "mercado",
      escopo: "familia",
      itens: ["Café"],
    });
    const item = t.itens[0]!;
    const r = await c.adminApi.patch(`/tarefas/itens/${item.id}`, {
      quantidade: 2.5,
      unidade: "kg",
      responsavelId: c.esposa.membroId,
    });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({
      quantidade: 2.5,
      unidade: "kg",
      responsavelId: c.esposa.membroId,
    });
    expect(
      (await tioApi.patch(`/tarefas/itens/${item.id}`, { responsavelId: tio.membroId })).statusCode,
    ).toBe(403);
    expect((await tioApi.patch(`/tarefas/itens/${item.id}`, { feito: true })).statusCode).toBe(200);
  });

  it("concluir levando os não pegos: vão para o próximo mercado aberto ou para um novo", async () => {
    const c = await casal(amb);
    const m1 = await criar(c.adminApi, {
      titulo: "Mercado",
      tipo: "mercado",
      escopo: "familia",
      prazo: "2026-12-20",
      responsaveis: [c.esposa.membroId],
      itens: ["Leite", "Pão", "Ovos"],
    });
    await c.adminApi.patch(`/tarefas/itens/${m1.itens[0]!.id}`, { feito: true });
    const r = await c.adminApi.post(`/tarefas/${m1.id}/concluir`, { levarPendentes: true });
    expect(r.statusCode, r.body).toBe(200);
    const novoId = r.json().levadosPara as string;
    const novo = (await c.adminApi.get(`/tarefas/${novoId}`)).json() as Tarefa;
    expect(novo).toMatchObject({
      tipo: "mercado",
      status: "aberta",
      prazo: null,
      responsaveis: [c.esposa.membroId],
    });
    expect(novo.itens.map((i) => [i.texto, i.feito])).toEqual([
      ["Pão", false],
      ["Ovos", false],
    ]);
    // O original guarda o que foi planejado.
    expect(((await c.adminApi.get(`/tarefas/${m1.id}`)).json() as Tarefa).itens).toHaveLength(3);

    // Já existe mercado aberto: vai para ele, sem repetir produto ainda não pego.
    const m2 = await criar(c.adminApi, {
      titulo: "Feira",
      tipo: "mercado",
      escopo: "familia",
      itens: ["Banana", "Pão"],
    });
    const r2 = await c.adminApi.post(`/tarefas/${m2.id}/concluir`, { levarPendentes: true });
    expect(r2.json().levadosPara).toBe(novoId);
    const depois = (await c.adminApi.get(`/tarefas/${novoId}`)).json() as Tarefa;
    expect(depois.itens.map((i) => i.texto)).toEqual(["Pão", "Ovos", "Banana"]);

    // Sem pedir, nada é levado.
    const m3 = await criar(c.adminApi, { titulo: "M3", tipo: "mercado", itens: ["Sal"] });
    expect((await c.adminApi.post(`/tarefas/${m3.id}/concluir`)).json().levadosPara).toBeNull();
  });
});

describe("mercado: cadastro", () => {
  it("categorias, produtos e listas salvas; tudo auditado", async () => {
    const c = await casal(amb);
    const cad = await cadastro(c.adminApi);
    const hort = cad.categorias.find((x) => x.nome === "Hortifrúti")!.id;
    const nova = await c.esposaApi.post("/mercado/categorias", { nome: "Pet" });
    expect(nova.statusCode, nova.body).toBe(201);
    const banana = (
      await c.esposaApi.post("/mercado/produtos", {
        nome: "Banana",
        categoriaId: hort,
        unidade: "kg",
      })
    ).json();
    const racao = (
      await c.adminApi.post("/mercado/produtos", { nome: "Ração", categoriaId: nova.json().id })
    ).json();
    // A outra pessoa edita o que a primeira criou.
    const ed = await c.adminApi.patch(`/mercado/produtos/${banana.id}`, { unidade: "un" });
    expect(ed.statusCode, ed.body).toBe(200);
    expect(
      (await c.adminApi.patch(`/mercado/produtos/${banana.id}`, { nome: "ração" })).statusCode,
    ).toBe(409);
    const l = await c.adminApi.post("/mercado/listas", {
      nome: "Mercado do mês",
      itens: [
        { produtoId: banana.id, quantidade: 12 },
        { produtoId: racao.id, quantidade: 1 },
      ],
    });
    expect(l.statusCode, l.body).toBe(201);
    expect(
      l.json().itens.map((i: { quantidade: number; unidade: string }) => [i.quantidade, i.unidade]),
    ).toEqual([
      [12, "un"],
      [1, "un"],
    ]);
    const troca = await c.esposaApi.patch(`/mercado/listas/${l.json().id}`, {
      itens: [{ produtoId: racao.id, quantidade: 2 }],
    });
    expect(troca.statusCode, troca.body).toBe(200);
    // Produto excluído some da lista salva; categoria excluída deixa o produto sem categoria.
    expect((await c.adminApi.del(`/mercado/categorias/${nova.json().id}`)).statusCode).toBe(204);
    const fim = await cadastro(c.adminApi);
    expect(fim.produtos.find((p) => p.id === racao.id)!.categoriaId).toBeNull();
    expect(fim.listas[0]!.itens).toEqual([
      expect.objectContaining({ produtoId: racao.id, quantidade: 2 }),
    ]);
    expect((await c.adminApi.del(`/mercado/produtos/${racao.id}`)).statusCode).toBe(204);
    expect((await cadastro(c.adminApi)).listas[0]!.itens).toEqual([]);
    const aud = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.entidade, "mercado_lista"), eq(auditoria.entidadeId, l.json().id)));
    expect(aud.map((a) => a.acao)).toEqual(["incluir", "editar"]);
  });

  it("ícone escolhido do item: grava cifrado, troca, volta ao automático e recusa chave estranha", async () => {
    const c = await casal(amb);
    const p = (
      await c.adminApi.post("/mercado/produtos", { nome: "Bombom", icone: "chocolate" })
    ).json();
    expect(p.icone).toBe("chocolate");
    const [linha] = await amb.banco.db
      .select()
      .from(mercadoProduto)
      .where(eq(mercadoProduto.id, p.id));
    expect(linha!.iconeCifrado!.toString("latin1")).not.toContain("chocolate");

    expect(
      (await c.esposaApi.patch(`/mercado/produtos/${p.id}`, { icone: "bala" })).json().icone,
    ).toBe("bala");
    expect(
      (await c.adminApi.patch(`/mercado/produtos/${p.id}`, { icone: null })).json().icone,
    ).toBeNull();
    expect(
      (await c.adminApi.patch(`/mercado/produtos/${p.id}`, { icone: "<script>" })).statusCode,
    ).toBe(400);
    const sem = (await c.adminApi.post("/mercado/produtos", { nome: "Arroz" })).json();
    expect(sem.icone).toBeNull();
  });

  it("categorias padrão só na primeira vez; outra família não vê nem mexe", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    const cad = await cadastro(a.adminApi);
    for (const x of cad.categorias) await a.adminApi.del(`/mercado/categorias/${x.id}`);
    expect((await cadastro(a.adminApi)).categorias).toEqual([]);
    const p = (await a.adminApi.post("/mercado/produtos", { nome: "Leite" })).json();
    const intruso = api(amb, b.admin, a.familiaId);
    expect((await intruso.get("/mercado")).statusCode).toBe(403);
    const naB = api(amb, b.admin, b.familiaId);
    expect((await naB.get("/mercado")).json().produtos).toEqual([]);
    expect((await naB.patch(`/mercado/produtos/${p.id}`, { nome: "x" })).statusCode).toBe(404);
    expect((await naB.del(`/mercado/produtos/${p.id}`)).statusCode).toBe(404);
    expect(
      (await naB.post("/mercado/listas", { nome: "x", itens: [{ produtoId: p.id }] })).statusCode,
    ).toBe(400);
  });
});
