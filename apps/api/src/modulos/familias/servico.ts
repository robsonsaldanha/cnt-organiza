import { and, eq } from "drizzle-orm";
import type { Contexto } from "../../contexto.js";
import { membro, usuario, type Papel } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { emailDe, nomeDe } from "../usuarios.js";

/** Membro ativo da família, com usuário. Membro de outra família ou excluído → 404. */
export async function membroDaFamilia(ctx: Contexto, familiaId: string, membroId: string) {
  const [m] = await ctx.db
    .select({ id: membro.id, usuarioId: membro.usuarioId, papel: membro.papel })
    .from(membro)
    .where(and(eq(membro.id, membroId), eq(membro.familiaId, familiaId), naoExcluido(membro)));
  if (!m) throw erros.naoEncontrado();
  return m;
}

export async function listarMembros(ctx: Contexto, familiaId: string) {
  const linhas = await ctx.db
    .select({
      id: membro.id,
      usuarioId: membro.usuarioId,
      papel: membro.papel,
      nome: usuario.nomeCifrado,
      email: usuario.emailCifrado,
      temporaria: usuario.senhaTemporaria,
    })
    .from(membro)
    .innerJoin(usuario, eq(usuario.id, membro.usuarioId))
    .where(and(eq(membro.familiaId, familiaId), naoExcluido(membro), naoExcluido(usuario)))
    .orderBy(membro.criadoEm, membro.id);
  return linhas.map((l) => ({
    id: l.id,
    usuarioId: l.usuarioId,
    nome: nomeDe(ctx, { id: l.usuarioId, nomeCifrado: l.nome }),
    email: emailDe(ctx, { id: l.usuarioId, emailCifrado: l.email }),
    papel: l.papel as Papel,
    senhaTemporaria: l.temporaria,
  }));
}
