import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ICONES_MERCADO } from "../src/lib/mercadoIconesCatalogo";
import { iconeDoItem, iconeSugerido } from "../src/lib/mercadoIcones";

describe("ícones do mercado", () => {
  it("acha o ícone genérico pelo nome, sem acento e em qualquer parte", () => {
    expect(iconeSugerido("Chocolate")).toBe("chocolate");
    expect(iconeSugerido("Barra de chocolate")).toBe("chocolate");
    expect(iconeSugerido("Chocolate em pó")).toBe("chocolate");
    expect(iconeSugerido("Pão francês")).toBe("baguete");
    expect(iconeSugerido("Leite condensado")).toBe("iogurte");
    expect(iconeSugerido("Leite")).toBe("leite");
    expect(iconeSugerido("Água sanitária")).toBe("detergente");
    expect(iconeSugerido("Creme dental")).toBe("escova-dente");
    expect(iconeSugerido("Molho de tomate")).toBe("tomate");
    expect(iconeSugerido("Ovos")).toBe("ovo");
    expect(iconeSugerido("Bananas")).toBe("banana");
    expect(iconeSugerido("Coisa estranha")).toBeNull();
  });

  it("ícone escolhido vence; sem palavra conhecida usa o da categoria; senão o carrinho", () => {
    expect(iconeDoItem({ nome: "Leite", icone: "queijo" })).toBe("queijo");
    expect(iconeDoItem({ nome: "Leite", icone: "inexistente" })).toBe("leite");
    expect(iconeDoItem({ nome: "Coisa estranha" }, "Limpeza")).toBe("esponja");
    expect(iconeDoItem({ nome: "Coisa estranha" }, "Minha categoria")).toBe("carrinho");
    expect(iconeDoItem({ nome: "Coisa estranha" })).toBe("carrinho");
  });

  it("cada ícone do catálogo tem imagem", () => {
    for (const i of ICONES_MERCADO)
      expect(existsSync(join(__dirname, "../assets/mercado", `${i.chave}.png`)), i.chave).toBe(
        true,
      );
  });
});
