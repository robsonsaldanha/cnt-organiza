import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto.js";
import { rotasCategorias } from "./categorias.js";
import { rotasContas } from "./contas.js";
import { rotasCompromissos } from "./compromissos.js";
import { rotasContasPagar } from "./contas-pagar.js";
import { rotasLancamentos } from "./lancamentos.js";
import { rotasResumo } from "./resumo.js";
import { rotasSugestoes } from "./sugestoes.js";

/** Todas as rotas de finanças (prefixo `/api/familias/:fid`). */
export function rotasFinancas(app: FastifyInstance, ctx: Contexto) {
  rotasCategorias(app, ctx);
  rotasContas(app, ctx);
  rotasLancamentos(app, ctx);
  rotasContasPagar(app, ctx);
  rotasCompromissos(app, ctx);
  rotasResumo(app, ctx);
  rotasSugestoes(app, ctx);
}
