import { describe, expect, it } from "vitest";
import {
  BANCOS,
  METODOS,
  TIPOS_CONTA,
  bancoSchema,
  metodoSchema,
  tipoContaSchema,
} from "../src/index.js";

describe("listas de finanças", () => {
  it("exporta as listas fixas do contrato", () => {
    expect(BANCOS).toEqual(["nubank", "itau", "mercado_pago", "c6", "caixa", "outro"]);
    expect(METODOS).toEqual(["pix", "boleto", "credito", "debito", "dinheiro", "transferencia"]);
    expect(TIPOS_CONTA).toEqual(["corrente", "poupanca", "carteira", "dinheiro", "cartao_credito"]);
  });

  it("os schemas Zod recusam valores fora da lista", () => {
    expect(bancoSchema.safeParse("nubank").success).toBe(true);
    expect(bancoSchema.safeParse("bradesco").success).toBe(false);
    expect(metodoSchema.safeParse("pix").success).toBe(true);
    expect(tipoContaSchema.safeParse("cartao_credito").success).toBe(true);
    expect(tipoContaSchema.safeParse("investimento").success).toBe(false);
  });
});
