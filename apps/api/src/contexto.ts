import type { FastifyRequest } from "fastify";
import { Chaves } from "./chaves.js";
import type { Config } from "./config.js";
import type { Db } from "./db/cliente.js";
import { hmac } from "./seguranca/cifra.js";

/** Dependências compartilhadas por todas as rotas. */
export type Contexto = {
  config: Config;
  db: Db;
  chaves: Chaves;
  /** Relógio injetável (testes controlam o tempo). */
  agora: () => Date;
};

export function criarContexto(
  config: Config,
  db: Db,
  agora: () => Date = () => new Date(),
): Contexto {
  return { config, db, chaves: new Chaves(db, config.chaveMestra), agora };
}

export type UsuarioLogado = { id: string; eDev: boolean; trocaSenha: boolean };

declare module "fastify" {
  interface FastifyRequest {
    usuario?: UsuarioLogado;
  }
}

/** Usuário autenticado da requisição (a guarda garante que existe). */
export function usuarioDe(req: FastifyRequest): UsuarioLogado {
  if (!req.usuario) throw new Error("rota sem guarda de autenticação");
  return req.usuario;
}

export function ipHash(ctx: Contexto, req: FastifyRequest): string {
  return hmac(ctx.config.chaveHmac, req.ip);
}

export const LIMITE_SENSIVEL = { rateLimit: { max: 10, timeWindow: "1 minute" } } as const;

/**
 * Executa várias escritas como uma só: se qualquer passo falhar, nada fica gravado
 * (evita família sem admin, usuário órfão ou escrita sem auditoria).
 */
export function emTransacao<T>(ctx: Contexto, fn: (ctx: Contexto) => Promise<T>): Promise<T> {
  return ctx.db.transaction((tx) => fn({ ...ctx, db: tx as unknown as Db }));
}
