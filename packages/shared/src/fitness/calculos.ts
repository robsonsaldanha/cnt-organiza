/**
 * Cálculos de fitness: funções puras, sem dependências (usadas pelo app e testadas aqui).
 * Referências: Mifflin-St Jeor (1990); faixas de IMC da OMS; método da Marinha americana
 * (Hodgdon e Beckett, 1984); Epley (1985); Compêndio de Atividades Físicas (METs).
 */

export const SEXOS = ["masculino", "feminino"] as const;
export const ATIVIDADES = ["sedentario", "leve", "moderado", "intenso", "muito_intenso"] as const;
export const OBJETIVOS = ["perder", "manter", "ganhar", "recompor"] as const;
export const RITMOS = ["lento", "moderado", "rapido"] as const;

export type Sexo = (typeof SEXOS)[number];
export type Atividade = (typeof ATIVIDADES)[number];
export type Objetivo = (typeof OBJETIVOS)[number];
export type Ritmo = (typeof RITMOS)[number];

export const NOMES_ATIVIDADE: Record<Atividade, string> = {
  sedentario: "Sedentário (pouco ou nenhum exercício)",
  leve: "Leve (1 a 3 dias por semana)",
  moderado: "Moderado (3 a 5 dias por semana)",
  intenso: "Intenso (6 a 7 dias por semana)",
  muito_intenso: "Muito intenso (treino duro e trabalho físico)",
};
export const NOMES_OBJETIVO: Record<Objetivo, string> = {
  perder: "Perder gordura",
  manter: "Manter o peso",
  ganhar: "Ganhar massa",
  recompor: "Recomposição (perder gordura e ganhar músculo)",
};
export const NOMES_RITMO: Record<Ritmo, string> = {
  lento: "Lento",
  moderado: "Moderado",
  rapido: "Rápido",
};

export const FATOR_ATIVIDADE: Record<Atividade, number> = {
  sedentario: 1.2,
  leve: 1.375,
  moderado: 1.55,
  intenso: 1.725,
  muito_intenso: 1.9,
};

/** Mínimo de calorias que o app sugere ou aceita como meta. */
export const PISO_KCAL: Record<Sexo, number> = { feminino: 1200, masculino: 1500 };
/** Maior déficit sugerido (fração do gasto total). */
export const DEFICIT_MAXIMO = 0.25;

/** Ajuste sobre o gasto total, por objetivo e ritmo (negativo = déficit). */
const AJUSTE: Record<Objetivo, Record<Ritmo, number>> = {
  perder: { lento: -0.1, moderado: -0.15, rapido: -0.2 },
  manter: { lento: 0, moderado: 0, rapido: 0 },
  ganhar: { lento: 0.05, moderado: 0.1, rapido: 0.15 },
  recompor: { lento: -0.05, moderado: -0.05, rapido: -0.05 },
};

/** Proteína e gordura em g/kg por objetivo (proteína 1,6–2,2; gordura 0,8–1,0). */
const GRAMAS_POR_KG: Record<Objetivo, { proteina: number; gordura: number }> = {
  perder: { proteina: 2.0, gordura: 0.8 },
  recompor: { proteina: 2.2, gordura: 0.8 },
  ganhar: { proteina: 1.8, gordura: 1.0 },
  manter: { proteina: 1.6, gordura: 1.0 },
};

export type MetasManuais = Partial<{
  kcal: number;
  proteinaG: number;
  carboidratoG: number;
  gorduraG: number;
  aguaMl: number;
}>;

export type PerfilCalculo = {
  sexo: Sexo;
  /** `AAAA-MM-DD` */
  nascimento: string;
  alturaCm: number;
  pesoKg: number;
  atividade: Atividade;
  objetivo: Objetivo;
  ritmo: Ritmo;
  manual?: MetasManuais | null;
};

export type Alerta = "piso" | "menor" | "abaixo_do_peso" | "idoso";

export type Metas = {
  idade: number;
  imc: number;
  faixaImc: FaixaImc;
  tmb: number;
  gasto: number;
  kcal: number;
  proteinaG: number;
  carboidratoG: number;
  gorduraG: number;
  aguaMl: number;
  /** Ajuste aplicado ao gasto (ex.: −0,15). */
  ajuste: number;
  alertas: Alerta[];
};

export type FaixaImc = "abaixo" | "normal" | "sobrepeso" | "obesidade";

const arred10 = (n: number) => Math.round(n / 10) * 10;
const arred1 = (n: number) => Math.round(n * 10) / 10;

/** Idade em anos completos numa data (`AAAA-MM-DD`). */
export function idade(nascimento: string, hoje: string): number {
  const [an, mn, dn] = nascimento.split("-").map(Number) as [number, number, number];
  const [ah, mh, dh] = hoje.split("-").map(Number) as [number, number, number];
  let anos = ah - an;
  if (mh < mn || (mh === mn && dh < dn)) anos--;
  return anos;
}

export function imc(pesoKg: number, alturaCm: number): number {
  const m = alturaCm / 100;
  return pesoKg / (m * m);
}

export function faixaImc(valor: number): FaixaImc {
  if (valor < 18.5) return "abaixo";
  if (valor < 25) return "normal";
  if (valor < 30) return "sobrepeso";
  return "obesidade";
}

/** Gasto basal (kcal/dia), Mifflin-St Jeor. */
export function tmb(p: { sexo: Sexo; pesoKg: number; alturaCm: number; idade: number }): number {
  const base = 10 * p.pesoKg + 6.25 * p.alturaCm - 5 * p.idade;
  return Math.round(base + (p.sexo === "masculino" ? 5 : -161));
}

export function gastoTotal(basal: number, atividade: Atividade): number {
  return basal * FATOR_ATIVIDADE[atividade];
}

/** Meta de calorias: gasto ± ajuste do objetivo, nunca abaixo do piso nem com déficit > 25%. */
export function metaCalorias(p: { gasto: number; sexo: Sexo; objetivo: Objetivo; ritmo: Ritmo }): {
  kcal: number;
  ajuste: number;
  limitadoPeloPiso: boolean;
} {
  const ajuste = Math.max(-DEFICIT_MAXIMO, AJUSTE[p.objetivo][p.ritmo]);
  const bruto = arred10(p.gasto * (1 + ajuste));
  const piso = PISO_KCAL[p.sexo];
  return bruto < piso
    ? { kcal: piso, ajuste, limitadoPeloPiso: true }
    : { kcal: bruto, ajuste, limitadoPeloPiso: false };
}

/** Peso usado para proteína/gordura: na obesidade, o peso do IMC 25 (evita metas exageradas). */
export function pesoReferencia(pesoKg: number, alturaCm: number): number {
  if (imc(pesoKg, alturaCm) < 30) return pesoKg;
  const m = alturaCm / 100;
  return 25 * m * m;
}

export function macros(p: { kcal: number; pesoKg: number; alturaCm: number; objetivo: Objetivo }): {
  proteinaG: number;
  gorduraG: number;
  carboidratoG: number;
} {
  const ref = pesoReferencia(p.pesoKg, p.alturaCm);
  const g = GRAMAS_POR_KG[p.objetivo];
  const proteinaG = Math.round(g.proteina * ref);
  const gorduraG = Math.round(g.gordura * ref);
  const carboidratoG = Math.max(0, Math.round((p.kcal - proteinaG * 4 - gorduraG * 9) / 4));
  return { proteinaG, gorduraG, carboidratoG };
}

/** Água diária: 35 ml por kg, arredondada de 50 em 50 ml. */
export function agua(pesoKg: number): number {
  return Math.round((pesoKg * 35) / 50) * 50;
}

/** Tudo o que a tela "Hoje" mostra, a partir do perfil. Metas manuais têm prioridade (piso vale). */
export function calcularMetas(p: PerfilCalculo, hoje: string): Metas {
  const anos = idade(p.nascimento, hoje);
  const valorImc = imc(p.pesoKg, p.alturaCm);
  const faixa = faixaImc(valorImc);
  const basal = tmb({ sexo: p.sexo, pesoKg: p.pesoKg, alturaCm: p.alturaCm, idade: anos });
  const gasto = gastoTotal(basal, p.atividade);
  const alertas: Alerta[] = [];

  // Fora dos limites seguros o app não sugere déficit: só manter (ou ganhar, se for o objetivo).
  let objetivo = p.objetivo;
  if (anos < 18) {
    alertas.push("menor");
    objetivo = "manter";
  } else if (faixa === "abaixo" && (objetivo === "perder" || objetivo === "recompor")) {
    alertas.push("abaixo_do_peso");
    objetivo = "manter";
  }
  if (anos >= 65) alertas.push("idoso");

  const meta = metaCalorias({ gasto, sexo: p.sexo, objetivo, ritmo: p.ritmo });
  if (meta.limitadoPeloPiso) alertas.push("piso");
  const piso = PISO_KCAL[p.sexo];
  const kcal = p.manual?.kcal ? Math.max(piso, p.manual.kcal) : meta.kcal;
  const auto = macros({ kcal, pesoKg: p.pesoKg, alturaCm: p.alturaCm, objetivo });
  const proteinaG = p.manual?.proteinaG ?? auto.proteinaG;
  const gorduraG = p.manual?.gorduraG ?? auto.gorduraG;
  const carboidratoG =
    p.manual?.carboidratoG ?? Math.max(0, Math.round((kcal - proteinaG * 4 - gorduraG * 9) / 4));

  return {
    idade: anos,
    imc: arred1(valorImc),
    faixaImc: faixa,
    tmb: basal,
    gasto: Math.round(gasto),
    kcal,
    proteinaG,
    carboidratoG,
    gorduraG,
    aguaMl: p.manual?.aguaMl ?? agua(p.pesoKg),
    ajuste: meta.ajuste,
    alertas,
  };
}

/**
 * % de gordura estimada (Marinha americana, medidas em cm). Mulher precisa do quadril.
 * Devolve null quando faltam medidas ou elas não fazem sentido.
 */
export function gorduraMarinha(p: {
  sexo: Sexo;
  alturaCm: number;
  cinturaCm: number;
  pescocoCm: number;
  quadrilCm?: number | null;
}): number | null {
  const log = Math.log10;
  let pct: number;
  if (p.sexo === "masculino") {
    const d = p.cinturaCm - p.pescocoCm;
    if (d <= 0) return null;
    pct = 495 / (1.0324 - 0.19077 * log(d) + 0.15456 * log(p.alturaCm)) - 450;
  } else {
    if (!p.quadrilCm) return null;
    const d = p.cinturaCm + p.quadrilCm - p.pescocoCm;
    if (d <= 0) return null;
    pct = 495 / (1.29579 - 0.35004 * log(d) + 0.221 * log(p.alturaCm)) - 450;
  }
  if (!Number.isFinite(pct) || pct < 2 || pct > 70) return null;
  return arred1(pct);
}

/** 1RM estimado (Epley). Uma repetição = a própria carga. */
export function epley(cargaKg: number, reps: number): number {
  if (reps <= 0 || cargaKg <= 0) return 0;
  if (reps === 1) return cargaKg;
  return arred1(cargaKg * (1 + reps / 30));
}

/** Calorias gastas numa atividade: MET × 3,5 × peso / 200 × minutos. */
export function kcalPorMet(met: number, pesoKg: number, minutos: number): number {
  return Math.round(((met * 3.5 * pesoKg) / 200) * minutos);
}

/** Atividades de cardio com MET aproximado (Compêndio de Atividades Físicas). */
export const CARDIOS: { id: string; nome: string; met: number }[] = [
  { id: "caminhada", nome: "Caminhada (ritmo moderado)", met: 3.5 },
  { id: "caminhada_rapida", nome: "Caminhada rápida", met: 4.3 },
  { id: "corrida_leve", nome: "Corrida leve (8 km/h)", met: 8.3 },
  { id: "corrida", nome: "Corrida (10 km/h)", met: 9.8 },
  { id: "bicicleta", nome: "Bicicleta ergométrica (moderada)", met: 6.8 },
  { id: "eliptico", nome: "Elíptico", met: 5.0 },
  { id: "escada", nome: "Escada / simulador de escada", met: 9.0 },
  { id: "remo", nome: "Remo ergômetro", met: 7.0 },
  { id: "pular_corda", nome: "Pular corda", met: 11.0 },
  { id: "natacao", nome: "Natação (moderada)", met: 5.8 },
  { id: "danca", nome: "Dança / aula aeróbica", met: 6.5 },
  { id: "hiit", nome: "HIIT / circuito", met: 8.0 },
];

/** Média dos valores dentro de uma janela de N dias terminando em cada data (datas em ordem). */
export function mediaMovel(
  pontos: { data: string; valor: number }[],
  dias = 7,
): { data: string; valor: number; media: number }[] {
  const ordenados = [...pontos].sort((a, b) => a.data.localeCompare(b.data));
  const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
  return ordenados.map((p) => {
    const fim = ms(p.data);
    const janela = ordenados.filter((q) => {
      const t = ms(q.data);
      return t <= fim && t > fim - dias * 86_400_000;
    });
    const media = janela.reduce((s, q) => s + q.valor, 0) / janela.length;
    return { ...p, media: arred1(media) };
  });
}
