import { and, asc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import {
  mercadoCategoria,
  mercadoLista,
  mercadoListaItem,
  mercadoProduto,
} from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { cifrarOpcional, decifrarOpcional, em, idSchema } from "../financas/comum.js";
import { acessoFinancas, type AcessoFin } from "../financas/visibilidade.js";
import { guarda } from "../auth/guarda.js";
import { UNIDADES_MERCADO, type UnidadeMercado } from "./listas.js";

/**
 * Cadastro do mercado, da família inteira: categorias, produtos e listas salvas. Qualquer membro
 * cria, edita e exclui (lógico, auditado).
 */

export type LinhaCategoria = typeof mercadoCategoria.$inferSelect;
export type LinhaProduto = typeof mercadoProduto.$inferSelect;
export type LinhaListaMercado = typeof mercadoLista.$inferSelect;
export type LinhaListaMercadoItem = typeof mercadoListaItem.$inferSelect;

/** Criadas na primeira leitura de uma família que nunca teve categoria. "Outros" por último. */
export const CATEGORIAS_PADRAO = [
  "Hortifrúti",
  "Açougue",
  "Padaria",
  "Laticínios",
  "Mercearia",
  "Bebidas",
  "Limpeza",
  "Higiene",
  "Outros",
];

/**
 * Palavras que indicam a categoria padrão de um item digitado ("leite" → Laticínios). Comparadas
 * sem acento, pelo começo do nome; a mais longa ganha ("agua sanitaria" antes de "agua").
 */
const PALAVRAS_CATEGORIA: Record<string, string[]> = {
  Hortifrúti: [
    "banana",
    "maca",
    "laranja",
    "limao",
    "tomate",
    "alface",
    "cebola",
    "alho",
    "batata",
    "cenoura",
    "mamao",
    "abacate",
    "uva",
    "morango",
    "pepino",
    "abobrinha",
    "abobora",
    "brocolis",
    "couve",
    "cheiro verde",
    "manga",
    "melancia",
    "melao",
    "pera",
    "abacaxi",
    "pimentao",
    "beterraba",
    "mandioca",
    "chuchu",
    "rucula",
    "salsinha",
    "cebolinha",
    "kiwi",
    "fruta",
    "verdura",
    "legume",
  ],
  Açougue: [
    "carne",
    "frango",
    "peixe",
    "linguica",
    "bife",
    "picanha",
    "costela",
    "alcatra",
    "patinho",
    "file",
    "coxa",
    "sobrecoxa",
    "peito de frango",
    "porco",
    "lombo",
    "bacon",
    "salsicha",
    "hamburguer",
    "acem",
    "musculo",
    "maminha",
    "fraldinha",
    "tilapia",
    "salmao",
    "camarao",
  ],
  Padaria: ["pao", "paes", "bolo", "torrada", "bisnaguinha", "rosca", "sonho", "croissant"],
  Laticínios: [
    "leite",
    "queijo",
    "iogurte",
    "manteiga",
    "requeijao",
    "creme de leite",
    "nata",
    "margarina",
    "mussarela",
    "muçarela",
    "presunto",
    "peito de peru",
    "ricota",
    "coalhada",
    "leite condensado",
  ],
  Mercearia: [
    "arroz",
    "feijao",
    "macarrao",
    "acucar",
    "sal",
    "farinha",
    "oleo",
    "azeite",
    "cafe",
    "molho",
    "extrato",
    "biscoito",
    "bolacha",
    "cereal",
    "aveia",
    "fuba",
    "tempero",
    "ovo",
    "ovos",
    "atum",
    "sardinha",
    "milho",
    "ervilha",
    "maionese",
    "ketchup",
    "mostarda",
    "chocolate",
    "achocolatado",
    "granola",
    "pipoca",
    "vinagre",
    "lentilha",
    "grao de bico",
    "gelatina",
    "fermento",
    "amido",
    "polvilho",
    "tapioca",
    "mel",
    "geleia",
  ],
  Bebidas: ["agua", "refrigerante", "suco", "cerveja", "vinho", "cha", "energetico", "refri"],
  Limpeza: [
    "detergente",
    "sabao",
    "amaciante",
    "desinfetante",
    "agua sanitaria",
    "alvejante",
    "esponja",
    "saco de lixo",
    "vassoura",
    "limpador",
    "multiuso",
    "papel toalha",
    "lustra moveis",
    "cloro",
    "pano",
    "flanela",
    "lava roupa",
    "lava loucas",
    "tira manchas",
    "inseticida",
  ],
  Higiene: [
    "shampoo",
    "xampu",
    "condicionador",
    "sabonete",
    "pasta de dente",
    "creme dental",
    "escova de dente",
    "desodorante",
    "papel higienico",
    "absorvente",
    "fio dental",
    "fralda",
    "cotonete",
    "hidratante",
    "protetor solar",
    "lenco umedecido",
    "barbeador",
    "algodao",
  ],
};
const PALAVRAS = Object.entries(PALAVRAS_CATEGORIA)
  .flatMap(([cat, ps]) => ps.map((p) => ({ p: chaveNome(p), cat })))
  .sort((a, b) => b.p.length - a.p.length);

/** Categoria padrão sugerida pelo nome do item, ou nulo. */
export function categoriaSugerida(nome: string): string | null {
  const n = chaveNome(nome);
  for (const { p, cat } of PALAVRAS)
    if (n === p || n.startsWith(`${p} `) || n === `${p}s`) return cat;
  return null;
}

export const nomeMercado = z.string().trim().min(1).max(100);
export const quantidadeSchema = z.number().positive().max(100_000);
export const unidadeSchema = z.enum(UNIDADES_MERCADO);

/** Mesmo produto/categoria: sem diferença de maiúscula, acento ou espaços extras. */
export function chaveNome(nome: string): string {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------- formato da API

export function categoriaParaApi(chave: Buffer, c: LinhaCategoria) {
  return {
    id: c.id,
    nome: decifrar(chave, c.nomeCifrado, em("mercado_categoria", c.id)("nome_cifrado")),
    ordem: c.ordem,
  };
}

export function produtoParaApi(chave: Buffer, p: LinhaProduto) {
  return {
    id: p.id,
    nome: nomeProduto(chave, p),
    categoriaId: p.categoriaId,
    unidade: p.unidade,
    icone: decifrarOpcional(chave, p.iconeCifrado, em("mercado_produto", p.id)("icone_cifrado")),
  };
}

/** Chave de um ícone do catálogo do app (o app ignora chave que não conhece). */
const iconeSchema = z
  .string()
  .regex(/^[a-z0-9-]{1,40}$/)
  .nullable();

export function nomeProduto(chave: Buffer, p: LinhaProduto): string {
  return decifrar(chave, p.nomeCifrado, em("mercado_produto", p.id)("nome_cifrado"));
}

export function listaMercadoParaApi(
  chave: Buffer,
  l: LinhaListaMercado,
  itens: LinhaListaMercadoItem[],
) {
  return {
    id: l.id,
    nome: decifrar(chave, l.nomeCifrado, em("mercado_lista", l.id)("nome_cifrado")),
    itens: itens
      .filter((i) => i.listaId === l.id && !i.excluidoEm)
      .sort((a, b) => a.ordem - b.ordem)
      .map((i) => ({
        id: i.id,
        produtoId: i.produtoId,
        quantidade: i.quantidade,
        unidade: i.unidade,
        ordem: i.ordem,
      })),
  };
}

// ---------------------------------------------------------------- leitura

function rastreioNovo(acc: AcessoFin, agora: Date) {
  return {
    criadoEm: agora,
    criadoPor: acc.autor,
    atualizadoEm: agora,
    atualizadoPor: acc.autor,
    excluidoEm: null,
    excluidoPor: null,
  };
}

function auditar(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  e: { acao: "incluir" | "editar"; entidade: string; id: string; antes?: unknown; depois: unknown },
) {
  return registrarAuditoria(ctx.db, acc.chave, {
    acao: e.acao,
    entidade: e.entidade,
    entidadeId: e.id,
    familiaId: acc.fid,
    usuarioId: acc.autor,
    antes: e.antes,
    depois: e.depois,
    ipHash: ipHash(ctx, req),
  });
}

/** Categorias ativas da família, em ordem. Cria as padrão se a família nunca teve nenhuma. */
export async function categoriasDaFamilia(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
): Promise<LinhaCategoria[]> {
  const todas = await ctx.db
    .select()
    .from(mercadoCategoria)
    .where(eq(mercadoCategoria.familiaId, acc.fid))
    .orderBy(asc(mercadoCategoria.ordem), asc(mercadoCategoria.criadoEm));
  if (todas.length === 0) {
    const agora = ctx.agora();
    const novas: LinhaCategoria[] = CATEGORIAS_PADRAO.map((nome, ordem) => {
      const id = novoId();
      return {
        id,
        familiaId: acc.fid,
        nomeCifrado: cifrar(acc.chave, nome, em("mercado_categoria", id)("nome_cifrado")),
        ordem,
        ...rastreioNovo(acc, agora),
      };
    });
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(mercadoCategoria).values(novas);
      for (const c of novas)
        await auditar(ctx, acc, req, {
          acao: "incluir",
          entidade: "mercado_categoria",
          id: c.id,
          depois: categoriaParaApi(acc.chave, c),
        });
    });
    return novas;
  }
  return todas.filter((c) => !c.excluidoEm);
}

export async function produtosDaFamilia(ctx: Contexto, fid: string): Promise<LinhaProduto[]> {
  return ctx.db
    .select()
    .from(mercadoProduto)
    .where(and(eq(mercadoProduto.familiaId, fid), naoExcluido(mercadoProduto)));
}

/** Produto ativo da família; senão 400. */
export async function produtoUsavel(ctx: Contexto, fid: string, id: string): Promise<LinhaProduto> {
  const [p] = await ctx.db
    .select()
    .from(mercadoProduto)
    .where(
      and(
        eq(mercadoProduto.id, id),
        eq(mercadoProduto.familiaId, fid),
        naoExcluido(mercadoProduto),
      ),
    );
  if (!p) throw erros.dadosInvalidos("Produto inválido.");
  return p;
}

async function categoriaUsavel(ctx: Contexto, fid: string, id: string) {
  const [c] = await ctx.db
    .select()
    .from(mercadoCategoria)
    .where(
      and(
        eq(mercadoCategoria.id, id),
        eq(mercadoCategoria.familiaId, fid),
        naoExcluido(mercadoCategoria),
      ),
    );
  if (!c) throw erros.dadosInvalidos("Categoria inválida.");
  return c;
}

/**
 * Produto de mesmo nome (sem diferença de maiúscula/acento) ou um novo, na categoria pedida, na
 * sugerida pelo nome (`categoriaSugerida`) ou em "Outros". Rode dentro da transação da escrita.
 */
export async function produtoPorNome(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  nome: string,
  opcoes: { categoriaId?: string | null; unidade?: UnidadeMercado; icone?: string | null } = {},
): Promise<LinhaProduto> {
  const k = chaveNome(nome);
  const existente = (await produtosDaFamilia(ctx, acc.fid)).find(
    (p) => chaveNome(nomeProduto(acc.chave, p)) === k,
  );
  if (existente) return existente;
  let categoriaId = opcoes.categoriaId ?? null;
  if (categoriaId) await categoriaUsavel(ctx, acc.fid, categoriaId);
  else {
    const categorias = await categoriasDaFamilia(ctx, acc, req);
    const porNome = (alvo: string) =>
      categorias.find((c) => chaveNome(categoriaParaApi(acc.chave, c).nome) === chaveNome(alvo))
        ?.id;
    const sugerida = categoriaSugerida(nome);
    categoriaId = (sugerida && porNome(sugerida)) || porNome("Outros") || null;
  }
  const id = novoId();
  const linha: LinhaProduto = {
    id,
    familiaId: acc.fid,
    nomeCifrado: cifrar(acc.chave, nome.trim(), em("mercado_produto", id)("nome_cifrado")),
    categoriaId,
    unidade: opcoes.unidade ?? "un",
    iconeCifrado: cifrarOpcional(
      acc.chave,
      opcoes.icone ?? null,
      em("mercado_produto", id)("icone_cifrado"),
    ),
    ...rastreioNovo(acc, ctx.agora()),
  };
  await ctx.db.insert(mercadoProduto).values(linha);
  await auditar(ctx, acc, req, {
    acao: "incluir",
    entidade: "mercado_produto",
    id,
    depois: produtoParaApi(acc.chave, linha),
  });
  return linha;
}

// ---------------------------------------------------------------- rotas

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

const itemListaSchema = z.object({
  produtoId: idSchema,
  quantidade: quantidadeSchema.default(1),
  unidade: unidadeSchema.optional(),
});

export function rotasMercado(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/mercado";

  async function linhaDe<
    T extends typeof mercadoCategoria | typeof mercadoProduto | typeof mercadoLista,
  >(tabela: T, acc: AcessoFin, id: string) {
    const [l] = await ctx.db
      .select()
      .from(tabela as typeof mercadoCategoria)
      .where(
        and(
          eq((tabela as typeof mercadoCategoria).id, id),
          eq((tabela as typeof mercadoCategoria).familiaId, acc.fid),
          naoExcluido(tabela as typeof mercadoCategoria),
        ),
      );
    if (!l) throw erros.naoEncontrado();
    return l as unknown as T["$inferSelect"];
  }

  async function itensDasListas(ids: string[]) {
    if (!ids.length) return [];
    return ctx.db
      .select()
      .from(mercadoListaItem)
      .where(and(inArray(mercadoListaItem.listaId, ids), naoExcluido(mercadoListaItem)));
  }

  /** Tudo do cadastro numa leitura: categorias, produtos e listas salvas. */
  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const categorias = await categoriasDaFamilia(ctx, acc, req);
    const ativas = new Set(categorias.map((c) => c.id));
    const produtos = (await produtosDaFamilia(ctx, acc.fid))
      .map((p) => produtoParaApi(acc.chave, p))
      .map((p) => ({
        ...p,
        categoriaId: p.categoriaId && ativas.has(p.categoriaId) ? p.categoriaId : null,
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const listas = await ctx.db
      .select()
      .from(mercadoLista)
      .where(and(eq(mercadoLista.familiaId, acc.fid), naoExcluido(mercadoLista)));
    const itens = await itensDasListas(listas.map((l) => l.id));
    const vivos = new Set(produtos.map((p) => p.id));
    return {
      categorias: categorias.map((c) => categoriaParaApi(acc.chave, c)),
      produtos,
      listas: listas
        .map((l) => listaMercadoParaApi(acc.chave, l, itens))
        .map((l) => ({ ...l, itens: l.itens.filter((i) => vivos.has(i.produtoId)) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    };
  });

  // ------------------------------------------------------------ categorias

  app.post<P>(`${base}/categorias`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z.object({ nome: nomeMercado }).parse(req.body);
    const atuais = await categoriasDaFamilia(ctx, acc, req);
    const k = chaveNome(d.nome);
    const igual = atuais.find((c) => chaveNome(categoriaParaApi(acc.chave, c).nome) === k);
    if (igual) return reply.status(200).send(categoriaParaApi(acc.chave, igual));
    const id = novoId();
    const linha: LinhaCategoria = {
      id,
      familiaId: acc.fid,
      nomeCifrado: cifrar(acc.chave, d.nome, em("mercado_categoria", id)("nome_cifrado")),
      ordem: Math.max(-1, ...atuais.map((c) => c.ordem)) + 1,
      ...rastreioNovo(acc, ctx.agora()),
    };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(mercadoCategoria).values(linha);
      await auditar(ctx, acc, req, {
        acao: "incluir",
        entidade: "mercado_categoria",
        id,
        depois: categoriaParaApi(acc.chave, linha),
      });
    });
    return reply.status(201).send(categoriaParaApi(acc.chave, linha));
  });

  app.patch<PI>(`${base}/categorias/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({ nome: nomeMercado.optional(), ordem: z.number().int().min(0).max(1000).optional() })
      .parse(req.body);
    const c = await linhaDe(mercadoCategoria, acc, req.params.id);
    const campos = {
      ...(d.nome !== undefined && {
        nomeCifrado: cifrar(acc.chave, d.nome, em("mercado_categoria", c.id)("nome_cifrado")),
      }),
      ...(d.ordem !== undefined && { ordem: d.ordem }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...c, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(mercadoCategoria).set(campos).where(eq(mercadoCategoria.id, c.id));
      await auditar(ctx, acc, req, {
        acao: "editar",
        entidade: "mercado_categoria",
        id: c.id,
        antes: categoriaParaApi(acc.chave, c),
        depois: categoriaParaApi(acc.chave, novo),
      });
    });
    return categoriaParaApi(acc.chave, novo);
  });

  /** Os produtos dela ficam sem categoria (o app mostra em "Sem categoria"). */
  app.delete<PI>(`${base}/categorias/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const c = await linhaDe(mercadoCategoria, acc, req.params.id);
    await excluirLogico(ctx.db, acc.chave, {
      tabela: "mercado_categoria",
      id: c.id,
      usuarioId: acc.autor,
      familiaId: acc.fid,
    });
    return reply.status(204).send();
  });

  // ------------------------------------------------------------ produtos

  app.post<P>(`${base}/produtos`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({
        nome: nomeMercado,
        categoriaId: idSchema.nullable().optional(),
        unidade: unidadeSchema.optional(),
        icone: iconeSchema.optional(),
      })
      .parse(req.body);
    const p = await emTransacao(ctx, (ctx) =>
      produtoPorNome(ctx, acc, req, d.nome, {
        categoriaId: d.categoriaId,
        unidade: d.unidade,
        icone: d.icone,
      }),
    );
    return reply.status(201).send(produtoParaApi(acc.chave, p));
  });

  app.patch<PI>(`${base}/produtos/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({
        nome: nomeMercado.optional(),
        categoriaId: idSchema.nullable().optional(),
        unidade: unidadeSchema.optional(),
        icone: iconeSchema.optional(),
      })
      .parse(req.body);
    const p = await linhaDe(mercadoProduto, acc, req.params.id);
    if (d.categoriaId) await categoriaUsavel(ctx, acc.fid, d.categoriaId);
    if (d.nome !== undefined) {
      const k = chaveNome(d.nome);
      const outro = (await produtosDaFamilia(ctx, acc.fid)).find(
        (x) => x.id !== p.id && chaveNome(nomeProduto(acc.chave, x)) === k,
      );
      if (outro) throw erros.conflito("Já existe um item com esse nome.");
    }
    const campos = {
      ...(d.nome !== undefined && {
        nomeCifrado: cifrar(acc.chave, d.nome, em("mercado_produto", p.id)("nome_cifrado")),
      }),
      ...(d.categoriaId !== undefined && { categoriaId: d.categoriaId }),
      ...(d.unidade !== undefined && { unidade: d.unidade }),
      ...(d.icone !== undefined && {
        iconeCifrado: cifrarOpcional(
          acc.chave,
          d.icone,
          em("mercado_produto", p.id)("icone_cifrado"),
        ),
      }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...p, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(mercadoProduto).set(campos).where(eq(mercadoProduto.id, p.id));
      await auditar(ctx, acc, req, {
        acao: "editar",
        entidade: "mercado_produto",
        id: p.id,
        antes: produtoParaApi(acc.chave, p),
        depois: produtoParaApi(acc.chave, novo),
      });
    });
    return produtoParaApi(acc.chave, novo);
  });

  /** Some do cadastro e das listas salvas; itens já postos num mercado continuam lá. */
  app.delete<PI>(`${base}/produtos/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const p = await linhaDe(mercadoProduto, acc, req.params.id);
    await excluirLogico(ctx.db, acc.chave, {
      tabela: "mercado_produto",
      id: p.id,
      usuarioId: acc.autor,
      familiaId: acc.fid,
    });
    return reply.status(204).send();
  });

  // ------------------------------------------------------------ listas salvas

  async function gravarItens(
    ctx: Contexto,
    acc: AcessoFin,
    listaId: string,
    itens: z.infer<typeof itemListaSchema>[],
  ): Promise<LinhaListaMercadoItem[]> {
    const agora = ctx.agora();
    const linhas: LinhaListaMercadoItem[] = [];
    const vistos = new Set<string>();
    for (const [ordem, i] of itens.entries()) {
      if (vistos.has(i.produtoId)) continue;
      vistos.add(i.produtoId);
      const p = await produtoUsavel(ctx, acc.fid, i.produtoId);
      linhas.push({
        id: novoId(),
        familiaId: acc.fid,
        listaId,
        produtoId: p.id,
        quantidade: i.quantidade,
        unidade: i.unidade ?? p.unidade,
        ordem,
        ...rastreioNovo(acc, agora),
      });
    }
    if (linhas.length) await ctx.db.insert(mercadoListaItem).values(linhas);
    return linhas;
  }

  app.post<P>(`${base}/listas`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({ nome: nomeMercado, itens: z.array(itemListaSchema).max(300).default([]) })
      .parse(req.body);
    const id = novoId();
    const linha: LinhaListaMercado = {
      id,
      familiaId: acc.fid,
      nomeCifrado: cifrar(acc.chave, d.nome, em("mercado_lista", id)("nome_cifrado")),
      ...rastreioNovo(acc, ctx.agora()),
    };
    const itens = await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(mercadoLista).values(linha);
      const itens = await gravarItens(ctx, acc, id, d.itens);
      await auditar(ctx, acc, req, {
        acao: "incluir",
        entidade: "mercado_lista",
        id,
        depois: listaMercadoParaApi(acc.chave, linha, itens),
      });
      return itens;
    });
    return reply.status(201).send(listaMercadoParaApi(acc.chave, linha, itens));
  });

  /** `itens`, se vier, substitui todos os itens da lista. */
  app.patch<PI>(`${base}/listas/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({ nome: nomeMercado.optional(), itens: z.array(itemListaSchema).max(300).optional() })
      .parse(req.body);
    const l = await linhaDe(mercadoLista, acc, req.params.id);
    const antes = await itensDasListas([l.id]);
    const campos = {
      ...(d.nome !== undefined && {
        nomeCifrado: cifrar(acc.chave, d.nome, em("mercado_lista", l.id)("nome_cifrado")),
      }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...l, ...campos };
    const itens = await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(mercadoLista).set(campos).where(eq(mercadoLista.id, l.id));
      let itens = antes;
      if (d.itens) {
        const agora = ctx.agora();
        if (antes.length)
          await ctx.db
            .update(mercadoListaItem)
            .set({ excluidoEm: agora, excluidoPor: acc.autor })
            .where(
              inArray(
                mercadoListaItem.id,
                antes.map((i) => i.id),
              ),
            );
        itens = await gravarItens(ctx, acc, l.id, d.itens);
      }
      await auditar(ctx, acc, req, {
        acao: "editar",
        entidade: "mercado_lista",
        id: l.id,
        antes: listaMercadoParaApi(acc.chave, l, antes),
        depois: listaMercadoParaApi(acc.chave, novo, itens),
      });
      return itens;
    });
    return listaMercadoParaApi(acc.chave, novo, itens);
  });

  app.delete<PI>(`${base}/listas/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const l = await linhaDe(mercadoLista, acc, req.params.id);
    await excluirLogico(ctx.db, acc.chave, {
      tabela: "mercado_lista",
      id: l.id,
      usuarioId: acc.autor,
      familiaId: acc.fid,
    });
    return reply.status(204).send();
  });
}
