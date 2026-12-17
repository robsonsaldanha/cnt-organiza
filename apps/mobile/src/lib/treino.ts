import { EXERCICIOS, type Exercicio, type Padrao } from "@organiza/shared/src/fitness/exercicios";
import type { Grupo } from "@organiza/shared/src/fitness/listas";
import type { ExercicioProprio, Ficha, Registro, Sessao, SerieFeita } from "./fitness";

/** Padrão aproximado de um exercício próprio (para sugerir trocas do mesmo tipo). */
const PADRAO_DO_GRUPO: Record<Grupo, Padrao> = {
  peito: "emp_h",
  costas: "pux_h",
  ombros: "emp_v",
  biceps: "biceps",
  triceps: "triceps",
  antebraco: "antebraco",
  quadriceps: "agachar",
  posterior: "quadril",
  gluteos: "gluteo",
  panturrilha: "pant",
  abdomen: "core",
  lombar: "lombar",
  corpo_todo: "agachar",
  cardio: "core",
};

export type ExercicioDaLista = Exercicio & { proprio: boolean };

/** Biblioteca do app + exercícios próprios da pessoa, num formato só. */
export function bibliotecaCompleta(proprios: Registro<ExercicioProprio>[]): ExercicioDaLista[] {
  return [
    ...EXERCICIOS.map((x) => ({ ...x, proprio: false })),
    ...proprios.map((p) => ({
      id: p.id,
      nome: p.dados.nome,
      grupo: p.dados.grupo,
      secundarios: p.dados.secundarios,
      equipamento: p.dados.equipamento,
      mecanica: p.dados.mecanica,
      padrao: PADRAO_DO_GRUPO[p.dados.grupo],
      evita: [],
      instrucoes: p.dados.instrucoes ?? "",
      dicas: p.dados.dicas ?? "",
      proprio: true,
    })),
  ];
}

/** Índice do próximo dia da ficha: o seguinte ao último treino registrado dela. */
export function proximoDia(fichaId: string, ficha: Ficha, sessoes: Registro<Sessao>[]): number {
  const ultima = sessoes
    .filter((s) => s.dados.fichaId === fichaId && s.dados.diaIndice != null)
    .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "") || ordemCriacao(b, a))[0];
  if (!ultima) return 0;
  return ((ultima.dados.diaIndice ?? 0) + 1) % ficha.dias.length;
}

const ordemCriacao = (a: Registro<Sessao>, b: Registro<Sessao>) =>
  (a.dados.inicio ?? "").localeCompare(b.dados.inicio ?? "");

/** Séries da última vez que a pessoa fez o exercício (e quando). */
export function ultimaVez(
  exercicioId: string,
  sessoes: Registro<Sessao>[],
): { data: string | null; series: SerieFeita[] } | undefined {
  const ordenadas = [...sessoes].sort(
    (a, b) => (b.data ?? "").localeCompare(a.data ?? "") || ordemCriacao(b, a),
  );
  for (const s of ordenadas) {
    const x = s.dados.exercicios.find((e) => e.exercicioId === exercicioId);
    if (x && x.series.some((r) => r.feita)) return { data: s.data, series: x.series };
  }
  return undefined;
}

/** Duração `1h 05min` / `42min` / `3:20`. */
export function duracao(seg: number, curto = false): string {
  if (curto) {
    const m = Math.floor(seg / 60);
    const s = Math.floor(seg % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }
  const h = Math.floor(seg / 3600);
  const m = Math.round((seg % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : `${m}min`;
}
