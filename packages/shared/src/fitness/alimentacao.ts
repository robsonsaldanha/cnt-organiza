/** Alimentação: nutrientes por quantidade, medidas caseiras, receitas e totais. Funções puras. */

export type Nutrientes = {
  kcal: number;
  proteinaG: number;
  carboidratoG: number;
  gorduraG: number;
  fibraG?: number | null;
  sodioMg?: number | null;
};

export type Medida = { nome: string; gramas: number };

const r1 = (n: number) => Math.round(n * 10) / 10;

export const ZERO: Required<{ [K in keyof Nutrientes]: number }> = {
  kcal: 0,
  proteinaG: 0,
  carboidratoG: 0,
  gorduraG: 0,
  fibraG: 0,
  sodioMg: 0,
};

/** Nutrientes de `gramas` de um alimento cujos valores são por 100 g. */
export function nutrientesPara(por100: Nutrientes, gramas: number): Nutrientes {
  const f = gramas / 100;
  return {
    kcal: Math.round(por100.kcal * f),
    proteinaG: r1(por100.proteinaG * f),
    carboidratoG: r1(por100.carboidratoG * f),
    gorduraG: r1(por100.gorduraG * f),
    fibraG: por100.fibraG == null ? null : r1(por100.fibraG * f),
    sodioMg: por100.sodioMg == null ? null : Math.round(por100.sodioMg * f),
  };
}

/** Soma de vários itens (nulos contam como zero). */
export function somar(itens: Nutrientes[]): Required<{ [K in keyof Nutrientes]: number }> {
  const t = { ...ZERO };
  for (const i of itens) {
    t.kcal += i.kcal;
    t.proteinaG += i.proteinaG;
    t.carboidratoG += i.carboidratoG;
    t.gorduraG += i.gorduraG;
    t.fibraG += i.fibraG ?? 0;
    t.sodioMg += i.sodioMg ?? 0;
  }
  return {
    kcal: Math.round(t.kcal),
    proteinaG: r1(t.proteinaG),
    carboidratoG: r1(t.carboidratoG),
    gorduraG: r1(t.gorduraG),
    fibraG: r1(t.fibraG),
    sodioMg: Math.round(t.sodioMg),
  };
}

/**
 * Medidas caseiras aproximadas de alimentos comuns da TACO (id → medidas). Referência prática;
 * o peso real varia: a pessoa sempre pode informar os gramas.
 */
export const MEDIDAS_TACO: Record<number, Medida[]> = {
  1: [
    { nome: "colher de sopa cheia", gramas: 25 },
    { nome: "escumadeira", gramas: 45 },
  ],
  3: [
    { nome: "colher de sopa cheia", gramas: 25 },
    { nome: "escumadeira", gramas: 45 },
  ],
  7: [{ nome: "colher de sopa", gramas: 10 }],
  8: [{ nome: "unidade", gramas: 5 }],
  13: [{ nome: "unidade", gramas: 6 }],
  40: [{ nome: "porção (cru)", gramas: 80 }],
  52: [{ nome: "fatia", gramas: 25 }],
  53: [{ nome: "unidade", gramas: 50 }],
  77: [{ nome: "folha", gramas: 10 }],
  78: [{ nome: "folha", gramas: 10 }],
  79: [{ nome: "folha", gramas: 10 }],
  91: [{ nome: "unidade média", gramas: 130 }],
  110: [{ nome: "unidade média", gramas: 80 }],
  131: [{ nome: "colher de sopa", gramas: 15 }],
  140: [{ nome: "unidade", gramas: 30 }],
  157: [{ nome: "unidade média", gramas: 100 }],
  179: [{ nome: "unidade", gramas: 85 }],
  182: [{ nome: "unidade", gramas: 55 }],
  214: [{ nome: "unidade", gramas: 140 }],
  215: [{ nome: "copo (200 ml)", gramas: 200 }],
  222: [{ nome: "unidade", gramas: 130 }],
  226: [{ nome: "meia unidade", gramas: 150 }],
  239: [{ nome: "unidade", gramas: 12 }],
  256: [{ nome: "unidade", gramas: 8 }],
  260: [{ nome: "colher de sopa", gramas: 13 }],
  261: [{ nome: "colher de chá", gramas: 5 }],
  263: [{ nome: "colher de chá", gramas: 5 }],
  272: [
    { nome: "colher de sopa", gramas: 13 },
    { nome: "colher de chá", gramas: 4 },
  ],
  277: [{ nome: "lata (drenada)", gramas: 120 }],
  342: [{ nome: "bife médio", gramas: 100 }],
  346: [{ nome: "bife médio", gramas: 100 }],
  377: [{ nome: "bife médio", gramas: 100 }],
  410: [{ nome: "filé médio", gramas: 100 }],
  448: [{ nome: "pote", gramas: 170 }],
  453: [{ nome: "colher de sopa", gramas: 20 }],
  457: [{ nome: "copo (200 ml)", gramas: 200 }],
  458: [{ nome: "copo (200 ml)", gramas: 200 }],
  461: [{ nome: "fatia", gramas: 30 }],
  463: [{ nome: "fatia", gramas: 15 }],
  467: [{ nome: "fatia", gramas: 15 }],
  468: [{ nome: "colher de sopa", gramas: 30 }],
  471: [{ nome: "xícara de café", gramas: 50 }],
  480: [{ nome: "lata (350 ml)", gramas: 350 }],
  481: [{ nome: "lata (350 ml)", gramas: 350 }],
  488: [{ nome: "unidade", gramas: 50 }],
  489: [{ nome: "unidade", gramas: 50 }],
  490: [{ nome: "unidade", gramas: 50 }],
  494: [
    { nome: "colher de sopa", gramas: 12 },
    { nome: "colher de chá", gramas: 4 },
  ],
  495: [{ nome: "tablete pequeno", gramas: 25 }],
  507: [{ nome: "colher de sopa", gramas: 20 }],
  557: [{ nome: "punhado", gramas: 30 }],
  561: [{ nome: "concha", gramas: 80 }],
  567: [{ nome: "concha", gramas: 80 }],
  589: [{ nome: "unidade", gramas: 4 }],
};

/** Receita: totais e valores por porção (gramas por porção = soma dos ingredientes ÷ porções). */
export function resumoReceita(r: {
  porcoes: number;
  ingredientes: (Nutrientes & { gramas: number })[];
}): { total: Nutrientes; porcao: Nutrientes; gramasPorcao: number; por100: Nutrientes } {
  const total = somar(r.ingredientes);
  const gramas = r.ingredientes.reduce((s, i) => s + i.gramas, 0);
  const p = Math.max(r.porcoes, 0.01);
  const gramasPorcao = Math.round((gramas / p) * 10) / 10;
  const porcao = {
    kcal: Math.round(total.kcal / p),
    proteinaG: r1(total.proteinaG / p),
    carboidratoG: r1(total.carboidratoG / p),
    gorduraG: r1(total.gorduraG / p),
    fibraG: r1(total.fibraG / p),
    sodioMg: Math.round(total.sodioMg / p),
  };
  const f = gramas > 0 ? 100 / gramas : 0;
  const por100 = {
    kcal: Math.round(total.kcal * f),
    proteinaG: r1(total.proteinaG * f),
    carboidratoG: r1(total.carboidratoG * f),
    gorduraG: r1(total.gorduraG * f),
    fibraG: r1(total.fibraG * f),
    sodioMg: Math.round(total.sodioMg * f),
  };
  return { total, porcao, gramasPorcao, por100 };
}

/** Distribuição das calorias entre os macros (% de proteína, carboidrato e gordura). */
export function percentuais(n: Nutrientes): {
  proteina: number;
  carboidrato: number;
  gordura: number;
} {
  const p = n.proteinaG * 4;
  const c = n.carboidratoG * 4;
  const g = n.gorduraG * 9;
  const t = p + c + g;
  if (t <= 0) return { proteina: 0, carboidrato: 0, gordura: 0 };
  return {
    proteina: Math.round((p / t) * 100),
    carboidrato: Math.round((c / t) * 100),
    gordura: Math.round((g / t) * 100),
  };
}
