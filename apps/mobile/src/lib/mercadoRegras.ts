/**
 * Regras puras das telas do mercado (sem React): agrupar por categoria, dividir entre quem vai
 * e quantidades. Testadas em `test/mercado.test.ts`.
 */
import type { CategoriaMercado, Produto, UnidadeMercado } from "./tarefas";

export const UNIDADES: { valor: UnidadeMercado; rotulo: string }[] = [
  { valor: "un", rotulo: "Unidade" },
  { valor: "kg", rotulo: "Quilo (kg)" },
  { valor: "g", rotulo: "Grama (g)" },
  { valor: "L", rotulo: "Litro (L)" },
  { valor: "ml", rotulo: "Mililitro (ml)" },
  { valor: "pct", rotulo: "Pacote" },
  { valor: "cx", rotulo: "Caixa" },
  { valor: "dz", rotulo: "Dúzia" },
];

type ComProduto = { produtoId: string | null };
export type Grupo<T> = { categoria: CategoriaMercado | null; itens: T[] };

/** Itens por categoria, na ordem das categorias; sem categoria por último. */
export function agruparPorCategoria<T extends ComProduto>(
  itens: T[],
  produtos: Produto[],
  categorias: CategoriaMercado[],
): Grupo<T>[] {
  const catDoProduto = new Map(produtos.map((p) => [p.id, p.categoriaId]));
  const porCat = new Map<string | null, T[]>();
  for (const i of itens) {
    const c = (i.produtoId && catDoProduto.get(i.produtoId)) || null;
    const chave = c && categorias.some((x) => x.id === c) ? c : null;
    if (!porCat.has(chave)) porCat.set(chave, []);
    porCat.get(chave)!.push(i);
  }
  const ordenadas = [...categorias].sort((a, b) => a.ordem - b.ordem);
  const out: Grupo<T>[] = [];
  for (const c of ordenadas)
    if (porCat.has(c.id)) out.push({ categoria: c, itens: porCat.get(c.id)! });
  if (porCat.has(null)) out.push({ categoria: null, itens: porCat.get(null)! });
  return out;
}

/**
 * Divide os itens entre as pessoas por categoria (cada categoria fica com uma pessoa só, para
 * ninguém cruzar o mercado), equilibrando a quantidade de itens. Devolve itemId → membroId.
 */
export function dividirPorCategoria<T extends ComProduto & { id: string }>(
  itens: T[],
  produtos: Produto[],
  categorias: CategoriaMercado[],
  pessoas: string[],
): Map<string, string> {
  const out = new Map<string, string>();
  if (!pessoas.length) return out;
  const grupos = agruparPorCategoria(itens, produtos, categorias).sort(
    (a, b) => b.itens.length - a.itens.length,
  );
  const carga = new Map(pessoas.map((p) => [p, 0]));
  for (const g of grupos) {
    const quem = [...carga.entries()].sort((a, b) => a[1] - b[1])[0]![0];
    carga.set(quem, carga.get(quem)! + g.itens.length);
    for (const i of g.itens) out.set(i.id, quem);
  }
  return out;
}

/** Passo do − / +: 0,5 para kg e L, 100 para g e ml, 1 para o resto. */
export function passo(unidade: UnidadeMercado | null): number {
  if (unidade === "kg" || unidade === "L") return 0.5;
  if (unidade === "g" || unidade === "ml") return 100;
  return 1;
}

/** Soma o passo (negativo tira); nunca abaixo de zero; arredonda a 3 casas. */
export function ajustar(q: number, sentido: 1 | -1, unidade: UnidadeMercado | null): number {
  return Math.max(0, Math.round((q + sentido * passo(unidade)) * 1000) / 1000);
}

/** "2,5" ou "2.5" → 2.5; vazio, zero ou inválido → null. */
export function lerQuantidade(texto: string): number | null {
  const n = Number(texto.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 100_000 ? Math.round(n * 1000) / 1000 : null;
}

export function numeroBr(q: number): string {
  return String(q).replace(".", ",");
}

/** "6 L", "2,5 kg", "3" (unidade simples não aparece). */
export function rotuloQuantidade(q: number | null, unidade: UnidadeMercado | null): string {
  if (q === null) return "";
  return !unidade || unidade === "un" ? numeroBr(q) : `${numeroBr(q)} ${unidade}`;
}
