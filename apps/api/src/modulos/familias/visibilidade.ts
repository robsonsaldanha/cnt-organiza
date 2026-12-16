import { and, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { ipHash, usuarioDe, type Contexto } from "../../contexto.js";
import type { Db } from "../../db/cliente.js";
import { membro, usuario, visibilidade } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { marcarExclusao, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { guarda } from "../auth/guarda.js";
import { criarAviso } from "../avisos/rotas.js";
import { nomeDe } from "../usuarios.js";
import { acessoFamilia } from "./acesso.js";
import { listarMembros } from "./servico.js";

/**
 * Regra única de visibilidade de dados individuais (usada por todos os módulos):
 * a própria pessoa; um par "A vê B" ativo; ou o responsável de um dependente.
 */
export async function podeVer(
  db: Db,
  familiaId: string,
  quemVeMembroId: string,
  quemEVistoMembroId: string,
): Promise<boolean> {
  // As duas pessoas precisam ser membros ativos (não excluídos) da família.
  const ativos = await db
    .select({ id: membro.id, papel: membro.papel, responsavel: membro.responsavelId })
    .from(membro)
    .innerJoin(usuario, eq(usuario.id, membro.usuarioId))
    .where(
      and(
        eq(membro.familiaId, familiaId),
        inArray(membro.id, [quemVeMembroId, quemEVistoMembroId]),
        naoExcluido(membro),
        naoExcluido(usuario),
      ),
    );
  const visto = ativos.find((m) => m.id === quemEVistoMembroId);
  if (!visto || !ativos.some((m) => m.id === quemVeMembroId)) return false;
  if (quemVeMembroId === quemEVistoMembroId) return true;
  if (visto.papel === "dependente" && visto.responsavel === quemVeMembroId) return true;
  const [par] = await db
    .select({ id: visibilidade.id })
    .from(visibilidade)
    .where(
      and(
        eq(visibilidade.familiaId, familiaId),
        eq(visibilidade.quemVeId, quemVeMembroId),
        eq(visibilidade.quemEVistoId, quemEVistoMembroId),
        naoExcluido(visibilidade),
      ),
    );
  return Boolean(par);
}

const corpo = z.object({
  quemVe: z.string().length(36),
  quemEVisto: z.string().length(36),
  permitido: z.boolean(),
});

export function rotasVisibilidade(app: FastifyInstance, ctx: Contexto) {
  app.get<{ Params: { fid: string } }>(
    "/api/familias/:fid/visibilidade",
    { preHandler: guarda(ctx) },
    async (req) => {
      await acessoFamilia(ctx, req, req.params.fid, "admin_familia");
      const linhas = await ctx.db
        .select({ quemVe: visibilidade.quemVeId, quemEVisto: visibilidade.quemEVistoId })
        .from(visibilidade)
        .where(and(eq(visibilidade.familiaId, req.params.fid), naoExcluido(visibilidade)));
      const ativos = new Set((await listarMembros(ctx, req.params.fid)).map((m) => m.id));
      return linhas.filter((l) => ativos.has(l.quemVe) && ativos.has(l.quemEVisto));
    },
  );

  app.put<{ Params: { fid: string } }>(
    "/api/familias/:fid/visibilidade",
    { preHandler: guarda(ctx) },
    async (req) => {
      const fid = req.params.fid;
      const { chave } = await acessoFamilia(ctx, req, fid, "admin_familia");
      const { quemVe, quemEVisto, permitido } = corpo.parse(req.body);
      if (quemVe === quemEVisto) throw erros.dadosInvalidos("Escolha duas pessoas diferentes.");

      const pessoas = await ctx.db
        .select({ id: membro.id, usuarioId: membro.usuarioId, nome: usuario.nomeCifrado })
        .from(membro)
        .innerJoin(usuario, eq(usuario.id, membro.usuarioId))
        .where(and(eq(membro.familiaId, fid), naoExcluido(membro)));
      const ve = pessoas.find((p) => p.id === quemVe);
      const visto = pessoas.find((p) => p.id === quemEVisto);
      if (!ve || !visto)
        throw erros.dadosInvalidos("As duas pessoas precisam ser membros desta família.");

      const autor = usuarioDe(req).id;
      const [existente] = await ctx.db
        .select()
        .from(visibilidade)
        .where(
          and(
            eq(visibilidade.familiaId, fid),
            eq(visibilidade.quemVeId, quemVe),
            eq(visibilidade.quemEVistoId, quemEVisto),
          ),
        );
      const ativo = existente && !existente.excluidoEm;
      if (ativo === permitido) return { quemVe, quemEVisto, permitido };

      // Uma única linha de auditoria ("visibilidade") por mudança: ligar, religar ou desligar.
      const alvo = { tabela: "visibilidade" as const, usuarioId: autor, familiaId: fid };
      let parId = existente?.id;
      if (permitido && existente)
        await marcarExclusao(ctx.db, { ...alvo, id: existente.id }, false);
      else if (permitido) {
        parId = novoId();
        await ctx.db.insert(visibilidade).values({
          id: parId,
          familiaId: fid,
          quemVeId: quemVe,
          quemEVistoId: quemEVisto,
          criadoPor: autor,
          atualizadoPor: autor,
        });
      } else await marcarExclusao(ctx.db, { ...alvo, id: existente!.id }, true);

      await registrarAuditoria(ctx.db, chave, {
        acao: "visibilidade",
        entidade: "visibilidade",
        entidadeId: parId,
        familiaId: fid,
        usuarioId: autor,
        depois: { quemVe, quemEVisto, permitido },
        ipHash: ipHash(ctx, req),
      });
      const nomeVe = nomeDe(ctx, { id: ve.usuarioId, nomeCifrado: ve.nome });
      await criarAviso(ctx, {
        usuarioId: visto.usuarioId,
        familiaId: fid,
        tipo: "visibilidade",
        texto: permitido
          ? `Seus gastos individuais agora estão visíveis para ${nomeVe}.`
          : `Seus gastos individuais deixaram de estar visíveis para ${nomeVe}.`,
        criadoPor: autor,
      });
      return { quemVe, quemEVisto, permitido };
    },
  );
}
