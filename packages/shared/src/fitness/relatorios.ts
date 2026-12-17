/** Relatórios e lembretes do Fitness: funções puras (sem rede, sem banco). */

type SerieFeita = { cargaKg: number; reps: number; feita: boolean };

const DIA_MS = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const arred1 = (n: number) => Math.round(n * 10) / 10;

/** Segunda-feira da semana de uma data `AAAA-MM-DD`. */
export function segundaDaSemana(data: string): string {
  const t = ms(data);
  const dia = new Date(t).getUTCDay(); // 0 = domingo
  return iso(t - ((dia + 6) % 7) * DIA_MS);
}

export type ResumoSemana = {
  semana: string; // segunda-feira
  diasComRegistro: number;
  kcalMedia: number | null;
  /** % dos dias com registro em que as calorias ficaram a até 10% da meta. */
  aderenciaPct: number | null;
  treinos: number;
  volumeKg: number;
  minutosTreino: number;
  /** Último peso registrado até o fim da semana (dentro dela). */
  pesoFim: number | null;
};

/** Calorias × meta, treinos e peso por semana (segunda a domingo), de `de` até `ate`. */
export function resumoSemanas(p: {
  de: string;
  ate: string;
  metaKcal: number;
  diario: { data: string; kcal: number }[];
  sessoes: { data: string; volumeKg: number; duracaoSeg: number }[];
  pesos: { data: string; valor: number }[];
}): ResumoSemana[] {
  const porDia = new Map<string, number>();
  for (const d of p.diario) porDia.set(d.data, (porDia.get(d.data) ?? 0) + d.kcal);
  const semanas: ResumoSemana[] = [];
  for (let t = ms(segundaDaSemana(p.de)); t <= ms(p.ate); t += 7 * DIA_MS) {
    const ini = iso(t);
    const fim = iso(t + 6 * DIA_MS);
    const dentro = (d: string) => d >= ini && d <= fim;
    const dias = [...porDia.entries()].filter(([d]) => dentro(d)).map(([, k]) => k);
    const ses = p.sessoes.filter((s) => dentro(s.data));
    const pesos = p.pesos
      .filter((x) => dentro(x.data))
      .sort((a, b) => a.data.localeCompare(b.data));
    const ok = dias.filter((k) => p.metaKcal > 0 && Math.abs(k - p.metaKcal) <= p.metaKcal * 0.1);
    semanas.push({
      semana: ini,
      diasComRegistro: dias.length,
      kcalMedia: dias.length ? Math.round(dias.reduce((s, k) => s + k, 0) / dias.length) : null,
      aderenciaPct: dias.length ? Math.round((ok.length / dias.length) * 100) : null,
      treinos: ses.length,
      volumeKg: Math.round(ses.reduce((s, x) => s + x.volumeKg, 0)),
      minutosTreino: Math.round(ses.reduce((s, x) => s + x.duracaoSeg, 0) / 60),
      pesoFim: pesos[pesos.length - 1]?.valor ?? null,
    });
  }
  return semanas;
}

/** Séries feitas e volume (carga × repetições) por grupo muscular, do maior volume ao menor. */
export function volumePorGrupo(
  sessoes: { exercicios: { grupo?: string | null; series: SerieFeita[] }[] }[],
): { grupo: string; series: number; volumeKg: number }[] {
  const mapa = new Map<string, { series: number; volumeKg: number }>();
  for (const s of sessoes)
    for (const x of s.exercicios) {
      const g = x.grupo ?? "outros";
      const atual = mapa.get(g) ?? { series: 0, volumeKg: 0 };
      for (const r of x.series)
        if (r.feita) {
          atual.series++;
          atual.volumeKg += r.cargaKg * r.reps;
        }
      if (atual.series) mapa.set(g, atual);
    }
  return [...mapa.entries()]
    .map(([grupo, v]) => ({ grupo, series: v.series, volumeKg: Math.round(v.volumeKg) }))
    .sort((a, b) => b.volumeKg - a.volumeKg);
}

/** 1RM estimado (Epley), igual a `epley` em calculos.ts. */
function umRM(cargaKg: number, reps: number): number {
  if (reps <= 0 || cargaKg <= 0) return 0;
  if (reps === 1) return cargaKg;
  return arred1(cargaKg * (1 + reps / 30));
}

/** Melhor série de cada treino de um exercício, em ordem de data. */
export function evolucaoCarga(
  sessoes: { data: string; exercicios: { exercicioId: string; series: SerieFeita[] }[] }[],
  exercicioId: string,
): { data: string; umRM: number; cargaMaxKg: number }[] {
  const pontos: { data: string; umRM: number; cargaMaxKg: number }[] = [];
  for (const s of sessoes) {
    let melhor = 0;
    let carga = 0;
    for (const x of s.exercicios)
      if (x.exercicioId === exercicioId)
        for (const r of x.series)
          if (r.feita && r.reps > 0) {
            melhor = Math.max(melhor, umRM(r.cargaKg, r.reps));
            carga = Math.max(carga, r.cargaKg);
          }
    if (melhor > 0) pontos.push({ data: s.data, umRM: melhor, cargaMaxKg: carga });
  }
  return pontos.sort((a, b) => a.data.localeCompare(b.data));
}

export type ConfigLembretes = {
  treino?: { ativo: boolean; hora: string; dias: number[] } | null;
  refeicoes?: { ativo: boolean; horarios: string[] } | null;
  agua?: { ativo: boolean; de: string; ate: string; intervaloMin: number } | null;
  pesagem?: { ativo: boolean; diaSemana: number; hora: string } | null;
} | null;

export type LembreteFitness = { id: string; quando: Date; titulo: string; corpo: string };

const minutos = (h: string) => {
  const [a, b] = h.split(":").map(Number);
  return (a ?? 0) * 60 + (b ?? 0);
};

/**
 * Lembretes dos próximos `dias` dias, no horário local do aparelho. Dias da semana: 0 = domingo.
 * Só horários depois de `agora`.
 */
export function lembretesFitness(cfg: ConfigLembretes, agora: Date, dias = 14): LembreteFitness[] {
  if (!cfg) return [];
  const itens: LembreteFitness[] = [];
  const base = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  for (let i = 0; i < dias; i++) {
    const dia = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const chave = `${dia.getFullYear()}${String(dia.getMonth() + 1).padStart(2, "0")}${String(dia.getDate()).padStart(2, "0")}`;
    const em = (m: number) =>
      new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Math.floor(m / 60), m % 60);
    const add = (id: string, m: number, titulo: string, corpo: string) => {
      const quando = em(m);
      if (quando.getTime() > agora.getTime())
        itens.push({ id: `${id}-${chave}-${m}`, quando, titulo, corpo });
    };
    const semana = dia.getDay();
    if (cfg.treino?.ativo && cfg.treino.dias.includes(semana))
      add(
        "treino",
        minutos(cfg.treino.hora),
        "Hora do treino",
        "Abra o Fitness para ver o treino do dia.",
      );
    if (cfg.pesagem?.ativo && cfg.pesagem.diaSemana === semana)
      add(
        "pesagem",
        minutos(cfg.pesagem.hora),
        "Dia de pesagem",
        "Registre o peso em jejum, de preferência.",
      );
    if (cfg.refeicoes?.ativo)
      for (const h of cfg.refeicoes.horarios)
        add("refeicao", minutos(h), "Registrar refeição", "Anote o que você comeu no diário.");
    if (cfg.agua?.ativo && cfg.agua.intervaloMin >= 15)
      for (let m = minutos(cfg.agua.de); m <= minutos(cfg.agua.ate); m += cfg.agua.intervaloMin)
        add("agua", m, "Beba água", "Um copo agora ajuda a bater a meta do dia.");
  }
  return itens.sort((a, b) => a.quando.getTime() - b.quando.getTime());
}
