import { describe, expect, it } from "vitest";
import { gradeDoMes, lerReais, mascaraCentavos, mascaraData } from "../src/lib/formato";

describe("máscara de valor (digita em centavos)", () => {
  it("cada dígito entra pela direita", () => {
    expect(mascaraCentavos("2")).toBe("0,02");
    expect(mascaraCentavos("20")).toBe("0,20");
    expect(mascaraCentavos("205")).toBe("2,05");
    expect(mascaraCentavos("123456")).toBe("1.234,56");
  });
  it("aceita o texto já mascarado mais um dígito, e apagar volta", () => {
    expect(mascaraCentavos("2,055")).toBe("20,55");
    expect(mascaraCentavos("0,2")).toBe("0,02");
    expect(mascaraCentavos("")).toBe("");
    expect(mascaraCentavos("0,0")).toBe("");
  });
  it("negativo só quando permitido, e lerReais entende o resultado", () => {
    expect(mascaraCentavos("-150", true)).toBe("-1,50");
    expect(mascaraCentavos("-150")).toBe("1,50");
    expect(lerReais(mascaraCentavos("123456"))).toBe(123456);
    expect(lerReais(mascaraCentavos("-150", true))).toBe(-150);
  });
});

describe("máscara de data", () => {
  it("põe as barras sozinha e limita a dd/mm/aaaa", () => {
    expect(mascaraData("1")).toBe("1");
    expect(mascaraData("150")).toBe("15/0");
    expect(mascaraData("15122026")).toBe("15/12/2026");
    expect(mascaraData("15/12/20269")).toBe("15/12/2026");
  });
});

describe("grade do calendário", () => {
  it("dezembro de 2026 começa na terça e tem 31 dias", () => {
    const g = gradeDoMes("2026-12");
    expect(g.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(g.filter(Boolean)).toHaveLength(31);
    expect(g.length % 7).toBe(0);
  });
});
