import { describe, expect, it } from "vitest";
import {
  agruparPorCategoria,
  ajustar,
  dividirPorCategoria,
  lerQuantidade,
  rotuloQuantidade,
} from "../src/lib/mercadoRegras";
import type { CategoriaMercado, Produto } from "../src/lib/tarefas";

const cats: CategoriaMercado[] = [
  { id: "c-limp", nome: "Limpeza", ordem: 2 },
  { id: "c-hort", nome: "Hortifrúti", ordem: 0 },
  { id: "c-lat", nome: "Laticínios", ordem: 1 },
];
const prod = (id: string, categoriaId: string | null): Produto => ({
  id,
  nome: id,
  categoriaId,
  unidade: "un",
});
const produtos = [
  prod("banana", "c-hort"),
  prod("alface", "c-hort"),
  prod("tomate", "c-hort"),
  prod("leite", "c-lat"),
  prod("sabao", "c-limp"),
  prod("pilha", null),
];
const item = (id: string) => ({ id: `i-${id}`, produtoId: id });

describe("mercado", () => {
  it("agrupa na ordem das categorias, sem categoria por último", () => {
    const g = agruparPorCategoria(
      ["sabao", "pilha", "banana", "leite", "alface"].map(item),
      produtos,
      cats,
    );
    expect(g.map((x) => [x.categoria?.nome ?? null, x.itens.map((i) => i.produtoId)])).toEqual([
      ["Hortifrúti", ["banana", "alface"]],
      ["Laticínios", ["leite"]],
      ["Limpeza", ["sabao"]],
      [null, ["pilha"]],
    ]);
  });

  it("divide por categoria equilibrando os itens", () => {
    const itens = ["banana", "alface", "tomate", "leite", "sabao", "pilha"].map(item);
    const d = dividirPorCategoria(itens, produtos, cats, ["robson", "samila"]);
    // Hortifrúti (3) inteiro com um; o resto (3) com o outro.
    const de = (p: string) => itens.filter((i) => d.get(i.id) === p).map((i) => i.produtoId);
    expect(de("robson")).toEqual(["banana", "alface", "tomate"]);
    expect(de("samila").sort()).toEqual(["leite", "pilha", "sabao"]);
    expect(dividirPorCategoria(itens, produtos, cats, []).size).toBe(0);
  });

  it("quantidade: passo pela unidade, nunca negativa, texto com vírgula", () => {
    expect(ajustar(1, 1, "un")).toBe(2);
    expect(ajustar(1, 1, "kg")).toBe(1.5);
    expect(ajustar(200, -1, "g")).toBe(100);
    expect(ajustar(0, -1, "un")).toBe(0);
    expect(lerQuantidade("2,5")).toBe(2.5);
    expect(lerQuantidade("0")).toBeNull();
    expect(lerQuantidade("abc")).toBeNull();
    expect(rotuloQuantidade(6, "L")).toBe("6 L");
    expect(rotuloQuantidade(2.5, "kg")).toBe("2,5 kg");
    expect(rotuloQuantidade(3, "un")).toBe("3");
  });
});
