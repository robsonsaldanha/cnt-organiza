import { and, eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { registrarAuditoria } from "../../auditoria.js";
import { ipHash, usuarioDe, type Contexto } from "../../contexto.js";
import { familia, membro, type Papel } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";

export type Acesso = { membroId?: string; papel?: Papel; viaDev: boolean; chave: Buffer };

/**
 * Garante que o usuário pode agir na família. Dev passa sempre e o acesso é auditado.
 * Família inexistente responde 403 (não revela o que existe).
 */
export async function acessoFamilia(
  ctx: Contexto,
  req: FastifyRequest,
  familiaId: string,
  exige: "membro" | "admin_familia",
): Promise<Acesso> {
  const u = usuarioDe(req);
  const [f] = await ctx.db
    .select({ id: familia.id })
    .from(familia)
    .where(and(eq(familia.id, familiaId), naoExcluido(familia)));
  if (!f) throw erros.proibido();
  const chave = await ctx.chaves.daFamilia(familiaId);

  if (u.eDev) {
    await registrarAuditoria(ctx.db, chave, {
      acao: "acesso_dev",
      entidade: "familia",
      entidadeId: familiaId,
      familiaId,
      usuarioId: u.id,
      depois: { metodo: req.method, rota: req.routeOptions.url },
      ipHash: ipHash(ctx, req),
    });
    return { viaDev: true, chave };
  }

  const [m] = await ctx.db
    .select({ id: membro.id, papel: membro.papel })
    .from(membro)
    .where(and(eq(membro.familiaId, familiaId), eq(membro.usuarioId, u.id), naoExcluido(membro)));
  if (!m) throw erros.proibido();
  if (exige === "admin_familia" && m.papel !== "admin_familia") throw erros.proibido();
  return { membroId: m.id, papel: m.papel, viaDev: false, chave };
}
