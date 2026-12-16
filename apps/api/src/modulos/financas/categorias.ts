import { and, asc, count, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { categoria, familia } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";
import { idSchema } from "./comum.js";
import { TIPOS_CATEGORIA } from "./listas.js";
import { acessoFinancas } from "./visibilidade.js";

type Tipo = (typeof TIPOS_CATEGORIA)[number];

/** Lista padrão de toda família nova (ícones no estilo SF Symbols, cores do sistema iOS). */
export const CATEGORIAS_PADRAO: { nome: string; tipo: Tipo; icone: string; cor: string }[] = [
  { nome: "Casa", tipo: "despesa", icone: "house", cor: "#007AFF" },
  { nome: "Mercado", tipo: "despesa", icone: "cart", cor: "#34C759" },
  { nome: "Transporte", tipo: "despesa", icone: "bus", cor: "#5AC8FA" },
  { nome: "Carro", tipo: "despesa", icone: "car", cor: "#5856D6" },
  { nome: "Saúde", tipo: "despesa", icone: "heart", cor: "#FF2D55" },
  { nome: "Educação", tipo: "despesa", icone: "book", cor: "#AF52DE" },
  { nome: "Lazer", tipo: "despesa", icone: "gamecontroller", cor: "#FF9500" },
  { nome: "Streaming e assinaturas", tipo: "despesa", icone: "play.tv", cor: "#FF3B30" },
  { nome: "Contas da casa", tipo: "despesa", icone: "doc.text", cor: "#30B0C7" },
  { nome: "Empréstimos", tipo: "despesa", icone: "banknote", cor: "#A2845E" },
  { nome: "Cartão", tipo: "despesa", icone: "creditcard", cor: "#64D2FF" },
  { nome: "Outros", tipo: "despesa", icone: "ellipsis.circle", cor: "#8E8E93" },
  { nome: "Salário", tipo: "receita", icone: "briefcase", cor: "#34C759" },
  { nome: "Extra", tipo: "receita", icone: "plus.circle", cor: "#30D158" },
  { nome: "Outros", tipo: "receita", icone: "ellipsis.circle", cor: "#8E8E93" },
];

type LinhaCategoria = typeof categoria.$inferSelect;

const localCategoria = (id: string) => ({ tabela: "categoria", coluna: "nome_cifrado", id });

export function categoriaParaApi(chave: Buffer, l: LinhaCategoria) {
  return {
    id: l.id,
    nome: decifrar(chave, l.nomeCifrado, localCategoria(l.id)),
    tipo: l.tipo,
    icone: l.icone,
    cor: l.cor,
    ordem: l.ordem,
  };
}

/** Grava a lista padrão (use dentro de uma transação). */
export async function semearCategorias(
  ctx: Contexto,
  chave: Buffer,
  familiaId: string,
  autor: string,
): Promise<void> {
  const linhas = CATEGORIAS_PADRAO.map((c, i) => {
    const id = novoId();
    return {
      id,
      familiaId,
      nomeCifrado: cifrar(chave, c.nome, localCategoria(id)),
      tipo: c.tipo,
      icone: c.icone,
      cor: c.cor,
      ordem: i,
      criadoPor: autor,
      atualizadoPor: autor,
    };
  });
  await ctx.db.insert(categoria).values(linhas);
  await registrarAuditoria(ctx.db, chave, {
    acao: "incluir",
    entidade: "categoria",
    familiaId,
    usuarioId: autor,
    depois: { padrao: true, quantidade: linhas.length },
  });
}

/** Família que nunca teve categoria (criada antes da Fase 4) recebe a lista padrão. */
async function garantirPadrao(ctx: Contexto, chave: Buffer, fid: string, autor: string) {
  await emTransacao(ctx, async (ctx) => {
    // Trava a linha da família: dois GETs simultâneos não semeiam duas vezes.
    await ctx.db.select({ id: familia.id }).from(familia).where(eq(familia.id, fid)).for("update");
    const [r] = await ctx.db
      .select({ n: count() })
      .from(categoria)
      .where(eq(categoria.familiaId, fid));
    if ((r?.n ?? 0) === 0) await semearCategorias(ctx, chave, fid, autor);
  });
}

async function listar(ctx: Contexto, fid: string) {
  return ctx.db
    .select()
    .from(categoria)
    .where(and(eq(categoria.familiaId, fid), naoExcluido(categoria)))
    .orderBy(asc(categoria.tipo), asc(categoria.ordem), asc(categoria.id));
}

/** Categoria ativa da família; senão 400 (é dado do corpo). */
export async function validarCategoria(ctx: Contexto, fid: string, id: string): Promise<void> {
  const [c] = await ctx.db
    .select({ id: categoria.id })
    .from(categoria)
    .where(and(eq(categoria.id, id), eq(categoria.familiaId, fid), naoExcluido(categoria)));
  if (!c) throw erros.dadosInvalidos("Categoria inválida.");
}

const cor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const icone = z
  .string()
  .regex(/^[a-z0-9.]+$/)
  .max(40);

const corpoNova = z.object({
  nome: z.string().trim().min(1).max(60),
  tipo: z.enum(TIPOS_CATEGORIA),
  icone: icone.default("tag"),
  cor: cor.default("#8E8E93"),
  ordem: z.number().int().min(0).max(10_000).optional(),
});

const corpoEdicao = z
  .object({
    nome: z.string().trim().min(1).max(60),
    tipo: z.enum(TIPOS_CATEGORIA),
    icone,
    cor,
    ordem: z.number().int().min(0).max(10_000),
  })
  .partial();

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

export function rotasCategorias(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/categorias";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    let linhas = await listar(ctx, acc.fid);
    if (linhas.length === 0) {
      await garantirPadrao(ctx, acc.chave, acc.fid, acc.autor);
      linhas = await listar(ctx, acc.fid);
    }
    return linhas.map((l) => categoriaParaApi(acc.chave, l));
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const dados = corpoNova.parse(req.body);
    const ordem = dados.ordem ?? (await listar(ctx, acc.fid)).length;
    const id = novoId();
    const linha = {
      id,
      familiaId: acc.fid,
      nomeCifrado: cifrar(acc.chave, dados.nome, localCategoria(id)),
      tipo: dados.tipo,
      icone: dados.icone,
      cor: dados.cor,
      ordem,
      criadoPor: acc.autor,
      atualizadoPor: acc.autor,
    };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(categoria).values(linha);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "incluir",
        entidade: "categoria",
        entidadeId: linha.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        depois: { ...dados, ordem },
        ipHash: ipHash(ctx, req),
      });
    });
    return reply.status(201).send({
      id: linha.id,
      nome: dados.nome,
      tipo: dados.tipo,
      icone: dados.icone,
      cor: dados.cor,
      ordem,
    });
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    idSchema.parse(req.params.id);
    const dados = corpoEdicao.parse(req.body);
    const [atual] = await ctx.db
      .select()
      .from(categoria)
      .where(
        and(
          eq(categoria.id, req.params.id),
          eq(categoria.familiaId, acc.fid),
          naoExcluido(categoria),
        ),
      );
    if (!atual) throw erros.naoEncontrado();
    const antes = categoriaParaApi(acc.chave, atual);
    const depois = { ...antes, ...dados };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db
        .update(categoria)
        .set({
          nomeCifrado: cifrar(acc.chave, depois.nome, localCategoria(atual.id)),
          tipo: depois.tipo,
          icone: depois.icone,
          cor: depois.cor,
          ordem: depois.ordem,
          atualizadoEm: ctx.agora(),
          atualizadoPor: acc.autor,
        })
        .where(eq(categoria.id, atual.id));
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "categoria",
        entidadeId: atual.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes,
        depois,
        ipHash: ipHash(ctx, req),
      });
    });
    return depois;
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const [atual] = await ctx.db
      .select({ id: categoria.id })
      .from(categoria)
      .where(
        and(
          eq(categoria.id, req.params.id),
          eq(categoria.familiaId, acc.fid),
          naoExcluido(categoria),
        ),
      );
    if (!atual) throw erros.naoEncontrado();
    await emTransacao(ctx, (ctx) =>
      excluirLogico(ctx.db, acc.chave, {
        tabela: "categoria",
        id: atual.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      }),
    );
    return reply.status(204).send();
  });
}
