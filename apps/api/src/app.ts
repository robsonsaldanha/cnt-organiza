import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import type { Contexto } from "./contexto.js";
import { ErroApi } from "./erros.js";
import { rotasAuth } from "./modulos/auth/rotas.js";
import { rotasAvisos } from "./modulos/avisos/rotas.js";
import { rotasAtivacao } from "./modulos/dev/ativacao.js";
import { rotasDev } from "./modulos/dev/rotas.js";
import { rotasFamilias } from "./modulos/familias/rotas.js";
import { rotasVisibilidade } from "./modulos/familias/visibilidade.js";

export type Deps = { ctx: Contexto };

/** Monta a aplicação Fastify com todas as rotas. Não abre porta: use listen() fora. */
export function criarApp(deps: Deps): FastifyInstance {
  const app = Fastify({
    logger:
      process.env.NODE_ENV === "test" || process.env.VITEST
        ? false
        : { redact: ["req.headers.authorization", "req.body", "res.body"] },
    trustProxy: true,
  });

  app.setErrorHandler((erro, _req, reply) => {
    if (erro instanceof ErroApi) {
      return reply
        .status(erro.status)
        .send({ erro: { codigo: erro.codigo, mensagem: erro.message } });
    }
    if (erro instanceof ZodError) {
      return reply
        .status(400)
        .send({ erro: { codigo: "dados_invalidos", mensagem: "Dados inválidos." } });
    }
    const status = (erro as { statusCode?: number }).statusCode;
    if (status === 429) {
      return reply.status(429).send({
        erro: { codigo: "muitas_tentativas", mensagem: "Muitas tentativas. Aguarde um pouco." },
      });
    }
    if (status && status < 500) {
      return reply
        .status(status)
        .send({ erro: { codigo: "dados_invalidos", mensagem: "Requisição inválida." } });
    }
    const e = erro instanceof Error ? erro : new Error(String(erro));
    app.log.error({ err: { message: e.message, stack: e.stack } }, "erro interno");
    return reply.status(500).send({ erro: { codigo: "erro_interno", mensagem: "Erro interno." } });
  });

  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ erro: { codigo: "nao_encontrado", mensagem: "Não encontrado." } }),
  );

  app.get("/api/saude", async () => ({ ok: true }));

  // Limite só onde a rota pede (config.rateLimit); chave = IP.
  void app.register(rateLimit, { global: false });
  void app.register(async (rotas) => {
    rotasAuth(rotas, deps.ctx);
    rotasAtivacao(rotas, deps.ctx);
    rotasAvisos(rotas, deps.ctx);
    rotasDev(rotas, deps.ctx);
    rotasFamilias(rotas, deps.ctx);
    rotasVisibilidade(rotas, deps.ctx);
  });

  return app;
}
