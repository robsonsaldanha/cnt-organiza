import { describe, expect, it } from "vitest";
import { dataBr, lerData, lerReais, nomeMes, paraCampo, reais, somarMes } from "../src/lib/formato";

describe("formato", () => {
  it("reais formata centavos em BRL", () => {
    expect(reais(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(reais(null)).toBe("a definir");
  });
  it("lerReais aceita vírgula, ponto de milhar e símbolo", () => {
    expect(lerReais("47,90")).toBe(4790);
    expect(lerReais("R$ 1.234,5")).toBe(123450);
    expect(lerReais("12")).toBe(1200);
    expect(lerReais("")).toBeNull();
    expect(lerReais("abc")).toBeNull();
  });
  it("paraCampo é o inverso de lerReais", () => {
    expect(paraCampo(4790)).toBe("47,90");
    expect(lerReais(paraCampo(123450))).toBe(123450);
  });
  it("datas no padrão brasileiro", () => {
    expect(dataBr("2026-12-05")).toBe("05/12/2026");
    expect(lerData("5/12/2026")).toBe("2026-12-05");
    expect(lerData("2026-12-05")).toBe("2026-12-05");
    expect(lerData("31-12-2026")).toBeNull();
  });
  it("meses", () => {
    expect(nomeMes("2026-12")).toBe("dezembro de 2026");
    expect(somarMes("2026-12", 1)).toBe("2027-01");
    expect(somarMes("2026-01", -1)).toBe("2025-12");
  });
});
