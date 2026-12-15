import { describe, expect, it } from "vitest";
import { carregarConfig } from "../src/config.js";
import { envDeTeste } from "./apoio/env.js";

describe("carregarConfig", () => {
  it("recusa config sem CHAVE_MESTRA", () => {
    const env = envDeTeste();
    delete env.CHAVE_MESTRA;
    expect(() => carregarConfig(env)).toThrow(/CHAVE_MESTRA/);
  });

  it("recusa CHAVE_MESTRA com tamanho errado", () => {
    const env = { ...envDeTeste(), CHAVE_MESTRA: Buffer.alloc(16).toString("base64") };
    expect(() => carregarConfig(env)).toThrow(/CHAVE_MESTRA/);
  });

  it("aplica padrões de PORTA e HOST", () => {
    const env = envDeTeste();
    delete env.PORTA;
    delete env.HOST;
    const config = carregarConfig(env);
    expect(config.porta).toBe(4100);
    expect(config.host).toBe("127.0.0.1");
  });
});
