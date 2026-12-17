import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { tarefa, tarefaColuna, tarefaLista } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar } from "../../seguranca/cifra.js";
import { em } from "../financas/comum.js";
import { ESCOPOS } from "../financas/listas.js";
import { acessoFinancas, podeAlterar, type AcessoFin } from "../financas/visibilidade.js";
import { guarda } from "../auth/guarda.js";
import {
  colunaParaApi,
  colunasDaLista,
  corSchema,
  iconeSchema,
  listaDaRota,
  listaParaApi,
  listaVisivel,
  type LinhaColuna,
  type LinhaLista,
} from "./comum.js";
import { VISOES_LISTA } from "./listas.js";

const nomeLista = z.string().trim().min(1).max(80);

const COLUNAS_PADRAO: { nome: string; concluida: boolean }[] = [
  { nome: "A fazer", concluida: false },
  { nome: "Fazendo", concluida: false },
  { nome: "Feito", concluida: true },
];

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

function novaColuna(
  acc: AcessoFin,
  listaId: string,
  nome: string,
  ordem: number,
  concluida: boolean,
  agora: Date,
): LinhaColuna {
  const id = novoId();
  return {
    id,
    familiaId: acc.fid,
    listaId,
    nomeCifrado: cifrar(acc.chave, nome, em("tarefa_coluna", id)("nome_cifrado")),
    ordem,
    concluida,
    criadoEm: agora,
    criadoPor: acc.autor,
    atualizadoEm: agora,
    atualizadoPor: acc.autor,
    excluidoEm: null,
    excluidoPor: null,
  };
}

/** Coluna ativa da família cuja lista a pessoa vê; senão 404. */
async function colunaDaRota(ctx: Contexto, acc: AcessoFin, id: string) {
  const [c] = await ctx.db
    .select()
    .from(tarefaColuna)
    .where(
      and(eq(tarefaColuna.id, id), eq(tarefaColuna.familiaId, acc.fid), naoExcluido(tarefaColuna)),
    );
  if (!c) throw erros.naoEncontrado();
  const lista = await listaDaRota(ctx, acc, c.listaId);
  return { c, lista };
}

function exigirEdicao(acc: AcessoFin, l: LinhaLista) {
  if (!podeAlterar(acc, l.membroId)) throw erros.proibido();
}

export function rotasListas(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/tarefas/listas";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const linhas = await ctx.db
      .select()
      .from(tarefaLista)
      .where(and(eq(tarefaLista.familiaId, acc.fid), naoExcluido(tarefaLista)))
      .orderBy(asc(tarefaLista.ordem), asc(tarefaLista.criadoEm), asc(tarefaLista.id));
    const visiveis: LinhaLista[] = [];
    for (const l of linhas) if (await listaVisivel(acc, l)) visiveis.push(l);
    if (!visiveis.length) return [];
    const ids = visiveis.map((l) => l.id);
    const colunas = await ctx.db
      .select()
      .from(tarefaColuna)
      .where(and(inArray(tarefaColuna.listaId, ids), naoExcluido(tarefaColuna)))
      .orderBy(asc(tarefaColuna.ordem), asc(tarefaColuna.criadoEm), asc(tarefaColuna.id));
    const contagem = await ctx.db
      .select({ listaId: tarefa.listaId, n: sql<number>`count(*)` })
      .from(tarefa)
      .where(and(inArray(tarefa.listaId, ids), eq(tarefa.status, "aberta"), naoExcluido(tarefa)))
      .groupBy(tarefa.listaId);
    const abertas = new Map(contagem.map((c) => [c.listaId, Number(c.n)]));
    return visiveis.map((l) => ({
      ...listaParaApi(acc.chave, l),
      colunas: colunas.filter((c) => c.listaId === l.id).map((c) => colunaParaApi(acc.chave, c)),
      abertas: abertas.get(l.id) ?? 0,
      podeEditar: podeAlterar(acc, l.membroId),
    }));
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({
        nome: nomeLista,
        escopo: z.enum(ESCOPOS).default("familia"),
        icone: iconeSchema.default("list"),
        cor: corSchema.default("#007aff"),
        visao: z.enum(VISOES_LISTA).default("lista"),
      })
      .parse(req.body);
    if (!acc.membroId) throw erros.dadosInvalidos("Informe o membro.");
    const id = novoId();
    const agora = ctx.agora();
    const [maior] = await ctx.db
      .select({ m: sql<number>`coalesce(max(${tarefaLista.ordem}), -1)` })
      .from(tarefaLista)
      .where(eq(tarefaLista.familiaId, acc.fid));
    const linha: LinhaLista = {
      id,
      familiaId: acc.fid,
      membroId: acc.membroId,
      escopo: d.escopo,
      nomeCifrado: cifrar(acc.chave, d.nome, em("tarefa_lista", id)("nome_cifrado")),
      icone: d.icone,
      cor: d.cor,
      visao: d.visao,
      ordem: Number(maior?.m ?? -1) + 1,
      criadoEm: agora,
      criadoPor: acc.autor,
      atualizadoEm: agora,
      atualizadoPor: acc.autor,
      excluidoEm: null,
      excluidoPor: null,
    };
    const colunas = COLUNAS_PADRAO.map((c, i) =>
      novaColuna(acc, id, c.nome, i, c.concluida, agora),
    );
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(tarefaLista).values(linha);
      await ctx.db.insert(tarefaColuna).values(colunas);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "incluir",
        entidade: "tarefa_lista",
        entidadeId: id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        depois: { ...listaParaApi(acc.chave, linha), colunas: COLUNAS_PADRAO },
        ipHash: ipHash(ctx, req),
      });
    });
    return reply.status(201).send({
      ...listaParaApi(acc.chave, linha),
      colunas: colunas.map((c) => colunaParaApi(acc.chave, c)),
      abertas: 0,
      podeEditar: true,
    });
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({
        nome: nomeLista.optional(),
        escopo: z.enum(ESCOPOS).optional(),
        icone: iconeSchema.optional(),
        cor: corSchema.optional(),
        visao: z.enum(VISOES_LISTA).optional(),
        ordem: z.number().int().min(0).max(100000).optional(),
      })
      .parse(req.body);
    const l = await listaDaRota(ctx, acc, req.params.id);
    exigirEdicao(acc, l);
    const campos = {
      ...(d.nome !== undefined && {
        nomeCifrado: cifrar(acc.chave, d.nome, em("tarefa_lista", l.id)("nome_cifrado")),
      }),
      ...(d.escopo !== undefined && { escopo: d.escopo }),
      ...(d.icone !== undefined && { icone: d.icone }),
      ...(d.cor !== undefined && { cor: d.cor }),
      ...(d.visao !== undefined && { visao: d.visao }),
      ...(d.ordem !== undefined && { ordem: d.ordem }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...l, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(tarefaLista).set(campos).where(eq(tarefaLista.id, l.id));
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "tarefa_lista",
        entidadeId: l.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: listaParaApi(acc.chave, l),
        depois: listaParaApi(acc.chave, novo),
        ipHash: ipHash(ctx, req),
      });
    });
    return listaParaApi(acc.chave, novo);
  });

  /** Exclui a lista e as tarefas dela (lógico; o dev pode reativar). */
  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const l = await listaDaRota(ctx, acc, req.params.id);
    exigirEdicao(acc, l);
    await emTransacao(ctx, async (ctx) => {
      const tarefas = await ctx.db
        .select({ id: tarefa.id })
        .from(tarefa)
        .where(and(eq(tarefa.listaId, l.id), naoExcluido(tarefa)));
      for (const t of tarefas)
        await excluirLogico(ctx.db, acc.chave, {
          tabela: "tarefa",
          id: t.id,
          usuarioId: acc.autor,
          familiaId: acc.fid,
        });
      await excluirLogico(ctx.db, acc.chave, {
        tabela: "tarefa_lista",
        id: l.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      });
    });
    return reply.status(204).send();
  });

  // ------------------------------------------------------------ colunas do kanban

  app.post<PI>(`${base}/:id/colunas`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z.object({ nome: nomeLista, concluida: z.boolean().default(false) }).parse(req.body);
    const l = await listaDaRota(ctx, acc, req.params.id);
    exigirEdicao(acc, l);
    const colunas = await colunasDaLista(ctx, l.id);
    if (colunas.length >= 12) throw erros.dadosInvalidos("No máximo 12 colunas.");
    // Coluna aberta nova entra antes da primeira coluna concluída; concluída vai para o fim.
    const primeiraConcluida = colunas.findIndex((c) => c.concluida);
    const pos = d.concluida || primeiraConcluida < 0 ? colunas.length : primeiraConcluida;
    const nova = novaColuna(acc, l.id, d.nome, pos, d.concluida, ctx.agora());
    await emTransacao(ctx, async (ctx) => {
      for (const [i, c] of colunas.entries()) {
        const ordem = i < pos ? i : i + 1;
        if (c.ordem !== ordem)
          await ctx.db.update(tarefaColuna).set({ ordem }).where(eq(tarefaColuna.id, c.id));
      }
      await ctx.db.insert(tarefaColuna).values(nova);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "incluir",
        entidade: "tarefa_coluna",
        entidadeId: nova.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        depois: colunaParaApi(acc.chave, nova),
        ipHash: ipHash(ctx, req),
      });
    });
    return reply.status(201).send(colunaParaApi(acc.chave, nova));
  });

  const baseColuna = "/api/familias/:fid/tarefas/colunas";

  app.patch<PI>(`${baseColuna}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({
        nome: nomeLista.optional(),
        ordem: z.number().int().min(0).max(100).optional(),
        concluida: z.boolean().optional(),
      })
      .parse(req.body);
    const { c, lista } = await colunaDaRota(ctx, acc, req.params.id);
    exigirEdicao(acc, lista);
    const colunas = await colunasDaLista(ctx, lista.id);
    if (d.concluida === true && !colunas.some((x) => x.id !== c.id && !x.concluida))
      throw erros.dadosInvalidos("A lista precisa de ao menos uma coluna aberta.");
    const campos = {
      ...(d.nome !== undefined && {
        nomeCifrado: cifrar(acc.chave, d.nome, em("tarefa_coluna", c.id)("nome_cifrado")),
      }),
      ...(d.concluida !== undefined && { concluida: d.concluida }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...c, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(tarefaColuna).set(campos).where(eq(tarefaColuna.id, c.id));
      if (d.ordem !== undefined) {
        // Reordena todas: tira a coluna e insere na posição pedida.
        const outras = colunas.filter((x) => x.id !== c.id);
        outras.splice(Math.min(d.ordem, outras.length), 0, c);
        for (const [i, x] of outras.entries())
          if (x.ordem !== i)
            await ctx.db.update(tarefaColuna).set({ ordem: i }).where(eq(tarefaColuna.id, x.id));
        novo.ordem = outras.indexOf(c);
      }
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "tarefa_coluna",
        entidadeId: c.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: colunaParaApi(acc.chave, c),
        depois: colunaParaApi(acc.chave, novo),
        ipHash: ipHash(ctx, req),
      });
    });
    return colunaParaApi(acc.chave, novo);
  });

  /** Exclui a coluna; as tarefas dela vão para a primeira coluna aberta que sobrar. */
  app.delete<PI>(`${baseColuna}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { c, lista } = await colunaDaRota(ctx, acc, req.params.id);
    exigirEdicao(acc, lista);
    const restantes = (await colunasDaLista(ctx, lista.id)).filter((x) => x.id !== c.id);
    const destino = restantes.find((x) => !x.concluida);
    if (!destino) throw erros.dadosInvalidos("A lista precisa de ao menos uma coluna aberta.");
    await emTransacao(ctx, async (ctx) => {
      const movidas = await ctx.db
        .select({ id: tarefa.id })
        .from(tarefa)
        .where(and(eq(tarefa.colunaId, c.id), eq(tarefa.familiaId, acc.fid)));
      for (const t of movidas) {
        await ctx.db
          .update(tarefa)
          .set({ colunaId: destino.id, atualizadoEm: ctx.agora(), atualizadoPor: acc.autor })
          .where(eq(tarefa.id, t.id));
        await registrarAuditoria(ctx.db, acc.chave, {
          acao: "editar",
          entidade: "tarefa",
          entidadeId: t.id,
          familiaId: acc.fid,
          usuarioId: acc.autor,
          antes: { colunaId: c.id },
          depois: { colunaId: destino.id },
          ipHash: ipHash(ctx, req),
        });
      }
      await excluirLogico(ctx.db, acc.chave, {
        tabela: "tarefa_coluna",
        id: c.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      });
    });
    return reply.status(204).send();
  });
}
