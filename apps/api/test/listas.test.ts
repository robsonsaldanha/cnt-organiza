import * as shared from "@organiza/shared";
import { describe, expect, it } from "vitest";
import * as listas from "../src/modulos/financas/listas.js";
import * as listasTarefas from "../src/modulos/tarefas/listas.js";

describe("listas fixas de finanças", () => {
  it("a cópia da API é igual à fonte oficial em packages/shared", () => {
    for (const nome of [
      "BANCOS",
      "METODOS",
      "TIPOS_CONTA",
      "TIPOS_LANCAMENTO",
      "TIPOS_CATEGORIA",
      "ESCOPOS",
      "ORIGENS",
      "STATUS_CONTA_PAGAR",
      "RECORRENCIAS",
      "STATUS_SUGESTAO",
      "TIPOS_COMPROMISSO",
      "PERIODICIDADES",
      "AO_TERMINAR",
      "STATUS_COMPROMISSO",
    ] as const) {
      expect(listas[nome], nome).toEqual(shared[nome]);
    }
  });

  it("a cópia de tarefas é igual à fonte oficial em packages/shared", () => {
    for (const nome of [
      "PRIORIDADES",
      "STATUS_TAREFA",
      "VISOES_LISTA",
      "TIPOS_REPETICAO",
      "BASES_REPETICAO",
      "TIPOS_TAREFA",
      "UNIDADES_MERCADO",
    ] as const) {
      expect(listasTarefas[nome], nome).toEqual(shared[nome]);
    }
  });
});
