import { registrarAuditoria } from "../../auditoria.js";
import { and, eq, isNull } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { randomBytes } from "node:crypto";
import type { Contexto } from "../../contexto.js";
import { sessao, usuario } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { novoId } from "../../ids.js";
import { hashToken } from "../../seguranca/senhas.js";

const ACESSO_SEGUNDOS = 15 * 60;
const REFRESH_DIAS = 30;

export async function emitirAcesso(ctx: Contexto, usuarioId: string): Promise<string> {
  const agora = Math.floor(ctx.agora().getTime() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(usuarioId)
    .setIssuedAt(agora)
    .setExpirationTime(agora + ACESSO_SEGUNDOS)
    .sign(ctx.config.jwtSegredo);
}

/** Valida o token de acesso e devolve o id do usuário. */
export async function verificarAcesso(ctx: Contexto, token: string): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, ctx.config.jwtSegredo, {
      algorithms: ["HS256"],
      currentDate: ctx.agora(),
    });
    if (!payload.sub) throw new Error("sem sub");
    return payload.sub;
  } catch {
    throw erros.naoAutenticado();
  }
}

export async function criarSessao(
  ctx: Contexto,
  usuarioId: string,
): Promise<{ acesso: string; refresh: string }> {
  const refresh = randomBytes(32).toString("base64url");
  await ctx.db.insert(sessao).values({
    id: novoId(),
    usuarioId,
    refreshHash: hashToken(refresh),
    expiraEm: new Date(ctx.agora().getTime() + REFRESH_DIAS * 86400_000),
    criadoEm: ctx.agora(),
  });
  return { acesso: await emitirAcesso(ctx, usuarioId), refresh };
}

export async function revogarTodas(
  ctx: Contexto,
  usuarioId: string,
  excetoHash?: string,
): Promise<void> {
  const condicoes = [eq(sessao.usuarioId, usuarioId), isNull(sessao.revogadoEm)];
  const linhas = await ctx.db
    .select({ id: sessao.id, hash: sessao.refreshHash })
    .from(sessao)
    .where(and(...condicoes));
  for (const l of linhas) {
    if (l.hash === excetoHash) continue;
    await ctx.db.update(sessao).set({ revogadoEm: ctx.agora() }).where(eq(sessao.id, l.id));
  }
}

/**
 * Troca um refresh por um novo (rotação). Reuso de refresh já usado indica roubo:
 * revoga todas as sessões do usuário.
 */
/** Refresh reaproveitado (provável roubo): derruba todas as sessões e deixa registrado. */
async function derrubarPorReuso(ctx: Contexto, usuarioId: string): Promise<void> {
  await revogarTodas(ctx, usuarioId);
  await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
    acao: "sessoes_revogadas",
    entidade: "usuario",
    entidadeId: usuarioId,
    usuarioId,
    depois: { motivo: "refresh_reutilizado" },
  });
}

export async function girarSessao(
  ctx: Contexto,
  refresh: string,
): Promise<{ usuarioId: string; acesso: string; refresh: string }> {
  const [s] = await ctx.db
    .select()
    .from(sessao)
    .where(eq(sessao.refreshHash, hashToken(refresh)));
  if (!s) throw erros.naoAutenticado();
  // Já usado = alguém guardou um refresh antigo (roubo): derruba todas as sessões.
  // Só revogado (saiu, trocou ou resetou a senha) = apenas recusa.
  if (s.usadoEm) {
    await derrubarPorReuso(ctx, s.usuarioId);
    throw erros.naoAutenticado();
  }
  if (s.revogadoEm) throw erros.naoAutenticado();
  const agora = ctx.agora().getTime();
  if (s.expiraEm.getTime() <= agora) throw erros.naoAutenticado();
  const [u] = await ctx.db
    .select({
      excluido: usuario.excluidoEm,
      temporaria: usuario.senhaTemporaria,
      expira: usuario.senhaExpiraEm,
    })
    .from(usuario)
    .where(eq(usuario.id, s.usuarioId));
  const tempExpirada = u?.temporaria && u.expira && u.expira.getTime() <= agora;
  if (!u || u.excluido || tempExpirada) throw erros.naoAutenticado();
  const [r] = await ctx.db
    .update(sessao)
    .set({ usadoEm: ctx.agora() })
    .where(and(eq(sessao.id, s.id), isNull(sessao.usadoEm)));
  if (r.affectedRows === 0) {
    await derrubarPorReuso(ctx, s.usuarioId);
    throw erros.naoAutenticado();
  }
  return { usuarioId: s.usuarioId, ...(await criarSessao(ctx, s.usuarioId)) };
}

export async function revogarRefresh(ctx: Contexto, refresh: string): Promise<void> {
  await ctx.db
    .update(sessao)
    .set({ revogadoEm: ctx.agora() })
    .where(and(eq(sessao.refreshHash, hashToken(refresh)), isNull(sessao.revogadoEm)));
}
