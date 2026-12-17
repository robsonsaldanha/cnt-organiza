import { and, desc, eq, gte, isNull, lte, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, usuarioDe, type Contexto } from "../../contexto.js";
import { fitnessRegistro, membro, TIPOS_FITNESS, type TipoFitness } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrarJson, decifrarJson } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";
import { acessoFamilia } from "../familias/acesso.js";
import { em } from "../financas/comum.js";
import { aguaSchema, dataSchema, perfilSchema, TIPOS, TIPOS_LIVRES } from "./esquemas.js";

/**
 * Fitness: dado de saúde. Cada pessoa só lê e escreve os próprios registros — nem o admin da
 * família vê os de outra pessoa. A conta dev só lê (com `?membro=`), e o acesso é auditado.
 */
type AcessoFit = { fid: string; chave: Buffer; membroId: string; autor: string; viaDev: boolean };

const idSchema = z.string().length(36);

async function acessoFitness(
  ctx: Contexto,
  req: FastifyRequest,
  fid: string,
  escrita: boolean,
): Promise<AcessoFit> {
  const a = await acessoFamilia(ctx, req, fid, "membro"); // dev: já grava `acesso_dev`
  const pedido = (req.query as { membro?: unknown } | undefined)?.membro;
  const autor = usuarioDe(req).id;
  if (a.viaDev) {
    if (escrita) throw erros.proibido();
    const membroId = idSchema.parse(pedido);
    const [m] = await ctx.db
      .select({ id: membro.id })
      .from(membro)
      .where(and(eq(membro.id, membroId), eq(membro.familiaId, fid), naoExcluido(membro)));
    if (!m) throw erros.naoEncontrado();
    return { fid, chave: a.chave, membroId, autor, viaDev: true };
  }
  if (!a.membroId) throw erros.proibido();
  // Ninguém pede os dados de outra pessoa: nem o admin.
  if (pedido !== undefined && pedido !== a.membroId) throw erros.proibido();
  return { fid, chave: a.chave, membroId: a.membroId, autor, viaDev: false };
}

type Linha = typeof fitnessRegistro.$inferSelect;
const local = (id: string) => em("fitness_registro", id)("dados_cifrado");

function paraApi(chave: Buffer, l: Linha) {
  return {
    id: l.id,
    tipo: l.tipo,
    data: l.data,
    dados: decifrarJson(chave, l.dadosCifrado, local(l.id)),
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

/** Condição "registro desta pessoa, deste tipo". */
function daPessoa(acc: AcessoFit, tipo: TipoFitness): SQL {
  return and(
    eq(fitnessRegistro.familiaId, acc.fid),
    eq(fitnessRegistro.membroId, acc.membroId),
    eq(fitnessRegistro.tipo, tipo),
  ) as SQL;
}

async function buscar(ctx: Contexto, acc: AcessoFit, tipo: TipoFitness, id: string) {
  idSchema.parse(id);
  const [l] = await ctx.db
    .select()
    .from(fitnessRegistro)
    .where(and(daPessoa(acc, tipo), eq(fitnessRegistro.id, id), naoExcluido(fitnessRegistro)));
  if (!l) throw erros.naoEncontrado();
  return l;
}

/** Auditoria de saúde: só ação, tipo e id — o conteúdo não vai para o log (minimização). */
function auditar(
  ctx: Contexto,
  req: FastifyRequest,
  acc: AcessoFit,
  acao: "incluir" | "editar",
  id: string,
  tipo: TipoFitness,
) {
  return registrarAuditoria(ctx.db, acc.chave, {
    acao,
    entidade: "fitness_registro",
    entidadeId: id,
    familiaId: acc.fid,
    usuarioId: acc.autor,
    depois: { tipo },
    ipHash: ipHash(ctx, req),
  });
}

/** Grava (ou revive) o registro único de uma pessoa: perfil ou a água de um dia. */
async function gravarUnico(
  ctx: Contexto,
  req: FastifyRequest,
  acc: AcessoFit,
  tipo: TipoFitness,
  chaveUnica: string,
  data: string | null,
  dados: unknown,
) {
  return emTransacao(ctx, async (ctx) => {
    const [atual] = await ctx.db
      .select({ id: fitnessRegistro.id })
      .from(fitnessRegistro)
      .where(and(daPessoa(acc, tipo), eq(fitnessRegistro.chave, chaveUnica)))
      .for("update");
    const id = atual?.id ?? novoId();
    const dadosCifrado = cifrarJson(acc.chave, dados, local(id));
    if (atual) {
      await ctx.db
        .update(fitnessRegistro)
        .set({
          dadosCifrado,
          data,
          excluidoEm: null,
          excluidoPor: null,
          atualizadoEm: ctx.agora(),
          atualizadoPor: acc.autor,
        })
        .where(eq(fitnessRegistro.id, id));
    } else {
      await ctx.db.insert(fitnessRegistro).values({
        id,
        familiaId: acc.fid,
        membroId: acc.membroId,
        tipo,
        data,
        chave: chaveUnica,
        dadosCifrado,
        criadoPor: acc.autor,
        atualizadoPor: acc.autor,
      });
    }
    await auditar(ctx, req, acc, atual ? "editar" : "incluir", id, tipo);
    return id;
  });
}

const consultaLista = z.object({
  de: dataSchema.optional(),
  ate: dataSchema.optional(),
  membro: z.string().optional(),
});
const corpoRegistro = z.object({ data: dataSchema.nullish(), dados: z.unknown() });

type P = { Params: { fid: string } };
type PT = { Params: { fid: string; tipo: string } };
type PTI = { Params: { fid: string; tipo: string; id: string } };
type PD = { Params: { fid: string; data: string } };

const MAX_LISTA = 5000;

export function rotasFitness(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/fitness";
  const tipoLivre = (t: string) => {
    const r = z.enum(TIPOS_LIVRES).safeParse(t);
    if (!r.success) throw erros.naoEncontrado();
    return r.data;
  };

  // ---------------------------------------------------------------- perfil (um por pessoa)

  app.get<P>(`${base}/perfil`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFitness(ctx, req, req.params.fid, false);
    const [l] = await ctx.db
      .select()
      .from(fitnessRegistro)
      .where(
        and(
          daPessoa(acc, "perfil"),
          eq(fitnessRegistro.chave, "perfil"),
          naoExcluido(fitnessRegistro),
        ),
      );
    return l ? paraApi(acc.chave, l) : { id: null, tipo: "perfil", data: null, dados: null };
  });

  app.put<P>(`${base}/perfil`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFitness(ctx, req, req.params.fid, true);
    const r = perfilSchema.safeParse(req.body);
    if (!r.success) throw erros.dadosInvalidos(r.error.issues[0]?.message);
    const id = await gravarUnico(ctx, req, acc, "perfil", "perfil", null, r.data);
    return { id, tipo: "perfil", data: null, dados: r.data };
  });

  // ---------------------------------------------------------------- água (um por dia)

  app.put<PD>(`${base}/agua/:data`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFitness(ctx, req, req.params.fid, true);
    const data = dataSchema.parse(req.params.data);
    const dados = aguaSchema.parse(req.body);
    const id = await gravarUnico(ctx, req, acc, "agua", data, data, dados);
    return { id, tipo: "agua", data, dados };
  });

  // ---------------------------------------------------------------- genéricas

  app.get<PT>(`${base}/:tipo`, { preHandler: guarda(ctx) }, async (req) => {
    const tipo = z.enum(TIPOS_FITNESS).safeParse(req.params.tipo);
    if (!tipo.success || tipo.data === "perfil") throw erros.naoEncontrado();
    const acc = await acessoFitness(ctx, req, req.params.fid, false);
    const q = consultaLista.parse(req.query ?? {});
    const filtros: SQL[] = [daPessoa(acc, tipo.data), isNull(fitnessRegistro.excluidoEm)];
    if (q.de) filtros.push(gte(fitnessRegistro.data, q.de));
    if (q.ate) filtros.push(lte(fitnessRegistro.data, q.ate));
    const linhas = await ctx.db
      .select()
      .from(fitnessRegistro)
      .where(and(...filtros))
      .orderBy(desc(fitnessRegistro.data), desc(fitnessRegistro.criadoEm))
      .limit(MAX_LISTA);
    return linhas.map((l) => paraApi(acc.chave, l));
  });

  app.get<PTI>(`${base}/:tipo/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const tipo = z.enum(TIPOS_FITNESS).safeParse(req.params.tipo);
    if (!tipo.success) throw erros.naoEncontrado();
    const acc = await acessoFitness(ctx, req, req.params.fid, false);
    return paraApi(acc.chave, await buscar(ctx, acc, tipo.data, req.params.id));
  });

  app.post<PT>(`${base}/:tipo`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const tipo = tipoLivre(req.params.tipo);
    const acc = await acessoFitness(ctx, req, req.params.fid, true);
    const corpo = corpoRegistro.parse(req.body);
    const def = TIPOS[tipo];
    const r = def.schema.safeParse(corpo.dados);
    if (!r.success) throw erros.dadosInvalidos(r.error.issues[0]?.message);
    if (def.exigeData && !corpo.data) throw erros.dadosInvalidos("Informe a data.");
    const id = novoId();
    const data = corpo.data ?? null;
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(fitnessRegistro).values({
        id,
        familiaId: acc.fid,
        membroId: acc.membroId,
        tipo,
        data,
        chave: null,
        dadosCifrado: cifrarJson(acc.chave, r.data, local(id)),
        criadoPor: acc.autor,
        atualizadoPor: acc.autor,
      });
      await auditar(ctx, req, acc, "incluir", id, tipo);
    });
    return reply.status(201).send({ id, tipo, data, dados: r.data });
  });

  app.put<PTI>(`${base}/:tipo/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const tipo = tipoLivre(req.params.tipo);
    const acc = await acessoFitness(ctx, req, req.params.fid, true);
    const atual = await buscar(ctx, acc, tipo, req.params.id);
    const corpo = corpoRegistro.parse(req.body);
    const def = TIPOS[tipo];
    const r = def.schema.safeParse(corpo.dados);
    if (!r.success) throw erros.dadosInvalidos(r.error.issues[0]?.message);
    const data = corpo.data === undefined ? atual.data : corpo.data;
    if (def.exigeData && !data) throw erros.dadosInvalidos("Informe a data.");
    await emTransacao(ctx, async (ctx) => {
      await ctx.db
        .update(fitnessRegistro)
        .set({
          dadosCifrado: cifrarJson(acc.chave, r.data, local(atual.id)),
          data,
          atualizadoEm: ctx.agora(),
          atualizadoPor: acc.autor,
        })
        .where(eq(fitnessRegistro.id, atual.id));
      await auditar(ctx, req, acc, "editar", atual.id, tipo);
    });
    return { id: atual.id, tipo, data, dados: r.data };
  });

  app.delete<PTI>(`${base}/:tipo/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const tipo = z.enum(TIPOS_FITNESS).safeParse(req.params.tipo);
    if (!tipo.success) throw erros.naoEncontrado();
    const acc = await acessoFitness(ctx, req, req.params.fid, true);
    const atual = await buscar(ctx, acc, tipo.data, req.params.id);
    await emTransacao(ctx, (ctx) =>
      excluirLogico(ctx.db, acc.chave, {
        tabela: "fitness_registro",
        id: atual.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      }),
    );
    return reply.status(204).send();
  });
}
