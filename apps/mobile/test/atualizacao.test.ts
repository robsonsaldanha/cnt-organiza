import { describe, expect, it } from "vitest";
import { decidirApk, lerMetadados } from "../src/lib/atualizacao";

describe("atualização do APK", () => {
  it("sem dados do servidor ou do aparelho: nada", () => {
    expect(decidirApk(null, { build: 9, minimoBuild: 9 })).toBe("nenhuma");
    expect(decidirApk(5, { build: null, minimoBuild: null })).toBe("nenhuma");
  });
  it("abaixo do mínimo: obrigatória; abaixo do publicado: opcional", () => {
    expect(decidirApk(5, { build: 9, minimoBuild: 8 })).toBe("obrigatoria");
    expect(decidirApk(8, { build: 9, minimoBuild: 8 })).toBe("opcional");
    expect(decidirApk(9, { build: 9, minimoBuild: 8 })).toBe("nenhuma");
    expect(decidirApk(10, { build: 9, minimoBuild: null })).toBe("nenhuma");
  });
});

describe("metadados da atualização de código", () => {
  it("lê obrigatória e mensagem; tolera manifesto sem metadados", () => {
    expect(lerMetadados({ metadata: { obrigatoria: "sim", mensagem: "Correção" } })).toEqual({
      obrigatoria: true,
      mensagem: "Correção",
    });
    expect(lerMetadados({ metadata: { obrigatoria: "nao", mensagem: "" } })).toEqual({
      obrigatoria: false,
      mensagem: null,
    });
    expect(lerMetadados(null)).toEqual({ obrigatoria: false, mensagem: null });
  });
});
