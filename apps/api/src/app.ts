import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import type { Contexto } from "./contexto.js";
import { ErroApi } from "./erros.js";
import { rotasApp } from "./modulos/app/rotas.js";
import { rotasAtualizacoes } from "./modulos/app/atualizacoes.js";
import { rotasAuth } from "./modulos/auth/rotas.js";
import { rotasAvisos } from "./modulos/avisos/rotas.js";
import { rotasAtivacao } from "./modulos/dev/ativacao.js";
import { rotasDev } from "./modulos/dev/rotas.js";
import { rotasFamilias } from "./modulos/familias/rotas.js";
import { rotasFinancas } from "./modulos/financas/index.js";
import { rotasFitness } from "./modulos/fitness/rotas.js";
import { rotasTaco } from "./modulos/fitness/taco.js";
import { rotasVisibilidade } from "./modulos/familias/visibilidade.js";
import { rotasModuloTarefas } from "./modulos/tarefas/index.js";

export type Deps = { ctx: Contexto };

/** Código de erro do MySQL (ex.: ER_DUP_ENTRY), procurado na cadeia de causas. */
function codigoDeBanco(erro: unknown): string | undefined {
  let atual: unknown = erro;
  for (let i = 0; atual && i < 5; i++) {
    const codigo = (atual as { code?: unknown }).code;
    if (typeof codigo === "string") return codigo;
    atual = (atual as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Monta a aplicação Fastify com todas as rotas. Não abre porta: use listen() fora. */
export function criarApp(deps: Deps): FastifyInstance {
  const app = Fastify({
    logger:
      process.env.NODE_ENV === "test" || process.env.VITEST
        ? false
        : {
            redact: ["req.headers.authorization", "req.body", "res.body"],
            serializers: {
              // Tokens na URL (link do APK: ?t=) não vão para o log.
              req: (req: { method: string; url: string; ip?: string }) => ({
                method: req.method,
                url: mascararUrl(req.url),
              }),
            },
          },
    // Só aceita X-Forwarded-For vindo do nginx local: o cliente não consegue forjar o IP.
    trustProxy: "127.0.0.1",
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
    const codigoBanco = codigoDeBanco(erro);
    if (codigoBanco === "ER_DUP_ENTRY") {
      return reply
        .status(409)
        .send({ erro: { codigo: "conflito", mensagem: "Registro duplicado." } });
    }
    // Nunca logar a mensagem: erros de consulta trazem os parâmetros (hashes, dados cifrados).
    const nome = erro instanceof Error ? erro.name : "Erro";
    app.log.error({ err: { nome, codigo: codigoBanco } }, "erro interno");
    return reply.status(500).send({ erro: { codigo: "erro_interno", mensagem: "Erro interno." } });
  });

  // Respostas da API trazem dados pessoais e financeiros: nenhum cache (navegador ou proxy) guarda.
  app.addHook("onSend", async (req, reply, corpo) => {
    // Exceção: arquivos das atualizações do app (públicos e imutáveis; o nome muda a cada versão).
    if (req.url.startsWith("/api") && !req.url.startsWith("/api/app/atualizacoes/arquivo/"))
      void reply.header("cache-control", "no-store");
    return corpo;
  });

  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ erro: { codigo: "nao_encontrado", mensagem: "Não encontrado." } }),
  );

  app.get("/api/saude", async () => ({ ok: true }));

  // Limite só onde a rota pede (config.rateLimit); chave = IP.
  void app.register(rateLimit, { global: false });
  void app.register(async (rotas) => {
    rotasApp(rotas, deps.ctx);
    rotasAtualizacoes(rotas, deps.ctx);
    rotasAuth(rotas, deps.ctx);
    rotasAtivacao(rotas, deps.ctx);
    rotasAvisos(rotas, deps.ctx);
    rotasDev(rotas, deps.ctx);
    rotasFamilias(rotas, deps.ctx);
    rotasVisibilidade(rotas, deps.ctx);
    rotasFinancas(rotas, deps.ctx);
    rotasFitness(rotas, deps.ctx);
    rotasTaco(rotas, deps.ctx);
    rotasModuloTarefas(rotas, deps.ctx);
  });

  return app;
}

/** Esconde valores de parâmetros sensíveis da URL antes de logar. */
export function mascararUrl(url: string): string {
  return url.replace(/([?&](?:t|token)=)[^&#]*/gi, "$1***");
}
