import { ICONE_DA_CATEGORIA, ICONES_MERCADO } from "./mercadoIconesCatalogo";

/** Minúsculas, sem acento, hífen vira espaço, espaços simples. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

const CHAVES = new Set(ICONES_MERCADO.map((i) => i.chave));

const PALAVRAS: { chave: string; tokens: string[] }[] = ICONES_MERCADO.flatMap((i) =>
  i.palavras.map((p) => ({ chave: i.chave, tokens: p.split(" ") })),
);

function bate(token: string, palavra: string): boolean {
  return token === palavra || token === `${palavra}s` || token === `${palavra}es`;
}

/**
 * Ícone genérico pelo nome do item: a palavra conhecida que aparece primeiro no nome
 * (empate: a mais longa). "Barra de chocolate" → chocolate; "Leite condensado" → o de doces de leite.
 */
export function iconeSugerido(nome: string): string | null {
  const tokens = normalizar(nome).split(" ");
  let melhor: { chave: string; pos: number; tam: number } | null = null;
  for (const p of PALAVRAS) {
    for (let i = 0; i + p.tokens.length <= tokens.length; i++) {
      if (!p.tokens.every((t, k) => bate(tokens[i + k]!, t))) continue;
      const tam = p.tokens.join(" ").length;
      if (!melhor || i < melhor.pos || (i === melhor.pos && tam > melhor.tam))
        melhor = { chave: p.chave, pos: i, tam };
      break;
    }
  }
  return melhor?.chave ?? null;
}

/** Ícone a mostrar: o escolhido pela família, senão o do nome, senão o da categoria, senão o carrinho. */
export function iconeDoItem(
  item: { nome: string; icone?: string | null },
  categoriaNome?: string | null,
): string {
  if (item.icone && CHAVES.has(item.icone)) return item.icone;
  return (
    iconeSugerido(item.nome) ??
    (categoriaNome ? ICONE_DA_CATEGORIA[normalizar(categoriaNome)] : undefined) ??
    "carrinho"
  );
}
