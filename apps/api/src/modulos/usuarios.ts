import { eq } from "drizzle-orm";
import type { Contexto } from "../contexto.js";
import { usuario } from "../db/schema.js";
import { erros } from "../erros.js";
import { novoId } from "../ids.js";
import { cifrar, decifrar, hashEmail, normalizarEmail } from "../seguranca/cifra.js";
import { gerarSenhaTemporaria, hashSenha } from "../seguranca/senhas.js";

export const VALIDADE_SENHA_TEMPORARIA_MS = 48 * 3600_000;

export type LinhaUsuario = typeof usuario.$inferSelect;

/** Busca por e-mail (inclui excluídos: o e-mail continua reservado). */
export async function buscarPorEmail(
  ctx: Contexto,
  email: string,
): Promise<LinhaUsuario | undefined> {
  const [u] = await ctx.db
    .select()
    .from(usuario)
    .where(eq(usuario.emailHash, hashEmail(ctx.config.chaveHmac, email)));
  return u;
}

const localUsuario = (id: string, coluna: string) => ({ tabela: "usuario", coluna, id });

export function nomeDe(ctx: Contexto, u: Pick<LinhaUsuario, "id" | "nomeCifrado">): string {
  return decifrar(ctx.chaves.sistema, u.nomeCifrado, localUsuario(u.id, "nome_cifrado"));
}

export function emailDe(ctx: Contexto, u: Pick<LinhaUsuario, "id" | "emailCifrado">): string {
  return decifrar(ctx.chaves.sistema, u.emailCifrado, localUsuario(u.id, "email_cifrado"));
}

/** Senha temporária nova: hash, validade de 48h e troca obrigatória. Devolve a senha em claro. */
export async function dadosSenhaTemporaria(ctx: Contexto) {
  const senha = gerarSenhaTemporaria();
  return {
    senha,
    campos: {
      senhaHash: await hashSenha(senha),
      senhaTemporaria: true,
      senhaExpiraEm: new Date(ctx.agora().getTime() + VALIDADE_SENHA_TEMPORARIA_MS),
      falhasLogin: 0,
      bloqueadoAte: null,
    },
  };
}

/** Cria usuário com senha temporária. E-mail já usado (mesmo excluído) → 409. */
export async function criarUsuario(
  ctx: Contexto,
  dados: { nome: string; email: string },
  criadoPor: string | null,
): Promise<{ id: string; senhaTemporaria: string }> {
  const email = normalizarEmail(dados.email);
  if (await buscarPorEmail(ctx, email))
    throw erros.conflito("Já existe uma conta com esse e-mail.");
  const id = novoId();
  const { senha, campos } = await dadosSenhaTemporaria(ctx);
  await ctx.db.insert(usuario).values({
    id,
    emailHash: hashEmail(ctx.config.chaveHmac, email),
    emailCifrado: cifrar(ctx.chaves.sistema, email, localUsuario(id, "email_cifrado")),
    nomeCifrado: cifrar(ctx.chaves.sistema, dados.nome.trim(), localUsuario(id, "nome_cifrado")),
    ...campos,
    criadoPor,
    atualizadoPor: criadoPor,
  });
  return { id, senhaTemporaria: senha };
}
