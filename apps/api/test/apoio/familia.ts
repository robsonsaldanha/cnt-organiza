import { eq } from "drizzle-orm";
import { usuario } from "../../src/db/schema.js";
import { hashSenha } from "../../src/seguranca/senhas.js";
import { auth, SENHA_BOA, type ambienteDeTeste } from "./app.js";

type Amb = Awaited<ReturnType<typeof ambienteDeTeste>>;

/** Define senha definitiva conhecida para um usuário (pula a troca obrigatória nos testes). */
export async function senhaDefinitiva(amb: Amb, usuarioId: string) {
  await amb.banco.db
    .update(usuario)
    .set({ senhaHash: await hashSenha(SENHA_BOA), senhaTemporaria: false, senhaExpiraEm: null })
    .where(eq(usuario.id, usuarioId));
}

/** Dev logado + família criada com admin pronto. */
export async function cenarioFamilia(amb: Amb, sufixo = "a") {
  await amb
    .usuarioPronto({ email: amb.ctx.config.devEmail, dev: true, nome: "Suporte" })
    .catch(() => undefined);
  const dev = await amb.tokenDe(amb.ctx.config.devEmail);
  const r = await amb.app.inject({
    method: "POST",
    url: "/api/dev/familias",
    headers: auth(dev),
    payload: {
      nome: `Família ${sufixo}`,
      admin: { nome: `Admin ${sufixo}`, email: `admin-${sufixo}@exemplo.test` },
    },
  });
  if (r.statusCode !== 201) throw new Error(`criar família: ${r.statusCode} ${r.body}`);
  const { familiaId, adminId, senhaTemporaria } = r.json();
  await senhaDefinitiva(amb, adminId);
  const admin = await amb.tokenDe(`admin-${sufixo}@exemplo.test`);
  return { dev, familiaId, adminId, senhaTemporaria, admin };
}

/** Cadastra um adulto na família e devolve ids + token dele (com senha definitiva). */
export async function cadastrarAdulto(
  amb: Amb,
  familiaId: string,
  adminToken: string,
  email: string,
  nome = "Adulto",
) {
  const r = await amb.app.inject({
    method: "POST",
    url: `/api/familias/${familiaId}/membros`,
    headers: auth(adminToken),
    payload: { nome, email, papel: "adulto" },
  });
  if (r.statusCode !== 201) throw new Error(`cadastrar: ${r.statusCode} ${r.body}`);
  const { membroId, usuarioId } = r.json();
  await senhaDefinitiva(amb, usuarioId);
  return { membroId, usuarioId, token: await amb.tokenDe(email) };
}
