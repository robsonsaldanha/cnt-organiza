import type { FastifyInstance } from "fastify";
import { criarApp } from "../../src/app.js";
import { carregarConfig, type Config } from "../../src/config.js";
import { criarContexto, type Contexto } from "../../src/contexto.js";
import { criarUsuario } from "../../src/modulos/usuarios.js";
import { hashSenha } from "../../src/seguranca/senhas.js";
import { usuario } from "../../src/db/schema.js";
import { eq } from "drizzle-orm";
import { bancoDeTeste } from "./banco.js";
import { envDeTeste } from "./env.js";

export const SENHA_BOA = "senha-forte-123";

/** Banco de teste compartilhado pelo arquivo + app nova por teste (rate limit zerado). */
export async function ambienteDeTeste() {
  const banco = await bancoDeTeste();
  const config: Config = carregarConfig(envDeTeste());
  let relogio: Date | null = null;
  const ctx: Contexto = criarContexto(config, banco.db, () => relogio ?? new Date());
  let app: FastifyInstance;

  return {
    banco,
    ctx,
    get app() {
      return app;
    },
    /** Chame no beforeEach. */
    async reiniciar() {
      relogio = null;
      await banco.limpar();
      app = criarApp({ ctx });
    },
    fixarRelogio(d: Date) {
      relogio = d;
    },
    /** Cria usuário com senha definitiva conhecida (SENHA_BOA). */
    async usuarioPronto(dados: { nome?: string; email: string; dev?: boolean }) {
      const { id } = await criarUsuario(
        ctx,
        { nome: dados.nome ?? "Pessoa Teste", email: dados.email },
        null,
      );
      await banco.db
        .update(usuario)
        .set({
          senhaHash: await hashSenha(SENHA_BOA),
          senhaTemporaria: false,
          senhaExpiraEm: null,
          eDev: dados.dev ?? false,
        })
        .where(eq(usuario.id, id));
      return id;
    },
    async login(email: string, senha = SENHA_BOA) {
      const r = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, senha },
      });
      return r;
    },
    async tokenDe(email: string, senha = SENHA_BOA): Promise<string> {
      const r = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, senha },
      });
      if (r.statusCode !== 200) throw new Error(`login falhou: ${r.statusCode} ${r.body}`);
      return r.json().acesso;
    },
  };
}

export const auth = (token: string) => ({ authorization: `Bearer ${token}` });
