import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto.js";
import { rotasEtiquetas } from "./etiquetas.js";
import { rotasListas } from "./listas-rotas.js";
import { rotasMercado } from "./mercado.js";
import { rotasTarefas } from "./tarefas.js";

/** Todas as rotas de tarefas (prefixos `/api/familias/:fid/tarefas` e `/mercado`). */
export function rotasModuloTarefas(app: FastifyInstance, ctx: Contexto) {
  rotasListas(app, ctx);
  rotasEtiquetas(app, ctx);
  rotasTarefas(app, ctx);
  rotasMercado(app, ctx);
}
