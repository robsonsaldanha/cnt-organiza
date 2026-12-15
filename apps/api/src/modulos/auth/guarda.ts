import { and, eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import type { Contexto } from "../../contexto.js";
import { usuario } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { verificarAcesso } from "./tokens.js";

export type OpcoesGuarda = { permitirTrocaSenha?: boolean; somenteDev?: boolean };

/**
 * preHandler de autenticação. O estado do usuário (dev, senha temporária, excluído)
 * vem sempre do banco, não do token: reset de senha e exclusão valem na hora.
 */
export function guarda(ctx: Contexto, opcoes: OpcoesGuarda = {}) {
  return async (req: FastifyRequest) => {
    const cabecalho = req.headers.authorization ?? "";
    const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
    if (!token) throw erros.naoAutenticado();
    const id = await verificarAcesso(ctx, token);
    const [u] = await ctx.db
      .select({ id: usuario.id, eDev: usuario.eDev, temporaria: usuario.senhaTemporaria })
      .from(usuario)
      .where(and(eq(usuario.id, id), naoExcluido(usuario)));
    if (!u) throw erros.naoAutenticado();
    req.usuario = { id: u.id, eDev: u.eDev, trocaSenha: u.temporaria };
    if (u.temporaria && !opcoes.permitirTrocaSenha) throw erros.trocaSenha();
    if (opcoes.somenteDev && !u.eDev) throw erros.proibido();
  };
}
