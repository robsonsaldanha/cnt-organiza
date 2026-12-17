import * as shared from "@organiza/shared";
import { describe, expect, it } from "vitest";
import * as esquemas from "../src/modulos/fitness/esquemas.js";

describe("listas fixas do Fitness", () => {
  it("a cópia da API é igual à fonte oficial em packages/shared", () => {
    for (const nome of [
      "SEXOS",
      "ATIVIDADES",
      "OBJETIVOS",
      "RITMOS",
      "EXPERIENCIAS",
      "LOCAIS",
      "LIMITACOES",
      "GRUPOS",
      "EQUIPAMENTOS",
      "MECANICAS",
      "FONTES_ALIMENTO",
      "PISO_KCAL",
    ] as const) {
      expect(esquemas[nome], nome).toEqual(shared[nome]);
    }
  });
});
