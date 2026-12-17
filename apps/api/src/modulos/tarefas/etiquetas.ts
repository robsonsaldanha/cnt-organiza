import { and, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { tarefaEtiqueta } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar } from "../../seguranca/cifra.js";
import { em } from "../financas/comum.js";
import { acessoFinancas, type AcessoFin } from "../financas/visibilidade.js";
import { guarda } from "../auth/guarda.js";
import { corSchema, etiquetaParaApi, type LinhaEtiqueta } from "./comum.js";

const nomeEtiqueta = z
  .string()
  .trim()
  .transform((s) => s.replace(/^#/, ""))
  .pipe(z.string().min(1).max(60));

/** Mesma etiqueta: sem diferença de maiúscula ou acento. */
function chaveNome(nome: string): string {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

async function etiquetasDaFamilia(ctx: Contexto, fid: string): Promise<LinhaEtiqueta[]> {
  return ctx.db
    .select()
    .from(tarefaEtiqueta)
    .where(and(eq(tarefaEtiqueta.familiaId, fid), naoExcluido(tarefaEtiqueta)));
}

async function criarEtiqueta(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  nome: string,
  cor = "#8e8e93",
): Promise<LinhaEtiqueta> {
  const id = novoId();
  const agora = ctx.agora();
  const linha: LinhaEtiqueta = {
    id,
    familiaId: acc.fid,
    nomeCifrado: cifrar(acc.chave, nome, em("tarefa_etiqueta", id)("nome_cifrado")),
    cor,
    criadoEm: agora,
    criadoPor: acc.autor,
    atualizadoEm: agora,
    atualizadoPor: acc.autor,
    excluidoEm: null,
    excluidoPor: null,
  };
  await ctx.db.insert(tarefaEtiqueta).values(linha);
  await registrarAuditoria(ctx.db, acc.chave, {
    acao: "incluir",
    entidade: "tarefa_etiqueta",
    entidadeId: id,
    familiaId: acc.fid,
    usuarioId: acc.autor,
    depois: etiquetaParaApi(acc.chave, linha),
    ipHash: ipHash(ctx, req),
  });
  return linha;
}

/**
 * Ids finais de etiquetas de uma tarefa: os informados (precisam ser da família) mais os nomes
 * novos (reaproveita a etiqueta de mesmo nome; senão cria). Rode dentro da transação da escrita.
 */
export async function resolverEtiquetas(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  ids: string[],
  novas: string[],
): Promise<string[]> {
  const existentes = await etiquetasDaFamilia(ctx, acc.fid);
  const porId = new Set(existentes.map((e) => e.id));
  for (const id of ids) if (!porId.has(id)) throw erros.dadosInvalidos("Etiqueta inválida.");
  const out = [...ids];
  const porNome = new Map(
    existentes.map((e) => [chaveNome(etiquetaParaApi(acc.chave, e).nome), e.id]),
  );
  for (const bruto of novas) {
    const nome = nomeEtiqueta.parse(bruto);
    const k = chaveNome(nome);
    let id = porNome.get(k);
    if (!id) {
      id = (await criarEtiqueta(ctx, acc, req, nome)).id;
      porNome.set(k, id);
    }
    out.push(id);
  }
  return [...new Set(out)];
}

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

function podeMexer(acc: AcessoFin, e: LinhaEtiqueta): boolean {
  return acc.viaDev || acc.eAdmin || e.criadoPor === acc.autor;
}

export function rotasEtiquetas(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/tarefas/etiquetas";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    return (await etiquetasDaFamilia(ctx, acc.fid))
      .map((e) => ({ ...etiquetaParaApi(acc.chave, e), podeEditar: podeMexer(acc, e) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z.object({ nome: nomeEtiqueta, cor: corSchema.optional() }).parse(req.body);
    return emTransacao(ctx, async (ctx) => {
      const [id] = await resolverEtiquetas(ctx, acc, req, [], [d.nome]);
      const [e] = await ctx.db.select().from(tarefaEtiqueta).where(eq(tarefaEtiqueta.id, id!));
      return reply.status(201).send(etiquetaParaApi(acc.chave, e!));
    });
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({ nome: nomeEtiqueta.optional(), cor: corSchema.optional() })
      .parse(req.body);
    const [e] = await ctx.db
      .select()
      .from(tarefaEtiqueta)
      .where(
        and(
          eq(tarefaEtiqueta.id, req.params.id),
          eq(tarefaEtiqueta.familiaId, acc.fid),
          naoExcluido(tarefaEtiqueta),
        ),
      );
    if (!e) throw erros.naoEncontrado();
    if (!podeMexer(acc, e)) throw erros.proibido();
    const campos = {
      ...(d.nome !== undefined && {
        nomeCifrado: cifrar(acc.chave, d.nome, em("tarefa_etiqueta", e.id)("nome_cifrado")),
      }),
      ...(d.cor !== undefined && { cor: d.cor }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...e, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(tarefaEtiqueta).set(campos).where(eq(tarefaEtiqueta.id, e.id));
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "tarefa_etiqueta",
        entidadeId: e.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: etiquetaParaApi(acc.chave, e),
        depois: etiquetaParaApi(acc.chave, novo),
        ipHash: ipHash(ctx, req),
      });
    });
    return etiquetaParaApi(acc.chave, novo);
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const [e] = await ctx.db
      .select()
      .from(tarefaEtiqueta)
      .where(
        and(
          eq(tarefaEtiqueta.id, req.params.id),
          eq(tarefaEtiqueta.familiaId, acc.fid),
          naoExcluido(tarefaEtiqueta),
        ),
      );
    if (!e) throw erros.naoEncontrado();
    if (!podeMexer(acc, e)) throw erros.proibido();
    // As tarefas guardam o id; a leitura ignora etiqueta excluída.
    await excluirLogico(ctx.db, acc.chave, {
      tabela: "tarefa_etiqueta",
      id: e.id,
      usuarioId: acc.autor,
      familiaId: acc.fid,
    });
    return reply.status(204).send();
  });
}

/** Ids de etiquetas ativas da família (para limpar ids de etiquetas excluídas na leitura). */
export async function idsEtiquetasAtivas(ctx: Contexto, fid: string): Promise<Set<string>> {
  return new Set((await etiquetasDaFamilia(ctx, fid)).map((e) => e.id));
}
