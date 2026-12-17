/**
 * Treino: gerador de ficha, troca de exercício, progressão de carga, recordes e volume.
 * Funções puras. A biblioteca entra como parâmetro (o app passa `EXERCICIOS` e os próprios).
 */
import type { Exercicio, Padrao } from "./exercicios.js";
import type { Objetivo } from "./calculos.js";
import type { Equipamento, Experiencia, Limitacao, Local, Mecanica } from "./listas.js";

export type PerfilTreino = {
  experiencia: Experiencia;
  diasSemana: number;
  minutosTreino: number;
  local: Local;
  limitacoes: Limitacao[];
  objetivo: Objetivo;
};

export type ItemGerado = {
  exercicioId: string;
  nome: string;
  grupo: Exercicio["grupo"];
  mecanica: Mecanica;
  series: number;
  repMin: number;
  repMax: number;
  cargaKg: number | null;
  descansoSeg: number;
  obs: string | null;
  biSet: number | null;
};
export type DiaGerado = {
  nome: string;
  foco: string;
  itens: ItemGerado[];
  cardio: { atividade: string; minutos: number } | null;
};
export type FichaGerada = { nome: string; descricao: string; dias: DiaGerado[] };

/** Onde cada equipamento existe. */
export const EQUIPAMENTO_POR_LOCAL: Record<Local, readonly Equipamento[]> = {
  academia: [
    "barra",
    "halter",
    "maquina",
    "polia",
    "peso_corpo",
    "kettlebell",
    "elastico",
    "banco",
    "outro",
  ],
  casa_halteres: ["halter", "peso_corpo", "elastico", "banco", "kettlebell"],
  peso_corpo: ["peso_corpo"],
};

/** Exercícios contados em segundos (isometria): repetições viram segundos. */
const ISOMETRICOS = new Set(["prancha", "prancha-lateral", "hollow", "agachamento-parede"]);

type Modelo = { nome: string; foco: string; padroes: Padrao[] };

const M = {
  corpoA: {
    nome: "Corpo todo",
    foco: "Pernas, peito, costas e ombros",
    padroes: [
      "agachar",
      "emp_h",
      "pux_h",
      "quadril",
      "emp_v",
      "core",
      "iso_ombro",
      "biceps",
      "triceps",
    ],
  },
  corpoB: {
    nome: "Corpo todo",
    foco: "Posterior, costas, peito e pernas",
    padroes: [
      "quadril",
      "pux_v",
      "emp_h",
      "unilat",
      "post_ombro",
      "core",
      "triceps",
      "biceps",
      "pant",
    ],
  },
  empurrar: {
    nome: "Peito, ombros e tríceps",
    foco: "Empurrar",
    padroes: ["emp_h", "emp_v", "emp_h", "iso_ombro", "iso_peito", "triceps", "triceps", "core"],
  },
  puxar: {
    nome: "Costas e bíceps",
    foco: "Puxar",
    padroes: ["pux_v", "pux_h", "pux_h", "post_ombro", "biceps", "biceps", "lombar", "antebraco"],
  },
  pernas: {
    nome: "Pernas e glúteos",
    foco: "Pernas",
    padroes: ["agachar", "quadril", "unilat", "quad", "post", "pant", "gluteo", "core"],
  },
  superior: {
    nome: "Superior",
    foco: "Peito, costas, ombros e braços",
    padroes: ["emp_h", "pux_h", "emp_v", "pux_v", "iso_ombro", "biceps", "triceps", "post_ombro"],
  },
  inferior: {
    nome: "Inferior",
    foco: "Pernas, glúteos e abdômen",
    padroes: ["agachar", "quadril", "unilat", "post", "quad", "pant", "core", "gluteo"],
  },
} satisfies Record<string, Modelo>;

/** Divisão por número de dias: modelo e variação (0 = A, 1 = B). */
function divisao(dias: number): { modelo: Modelo; variacao: number; divisao: string }[] {
  const d = Math.max(1, Math.min(7, Math.round(dias)));
  if (d === 1) return [{ modelo: M.corpoA, variacao: 0, divisao: "Corpo todo" }];
  if (d === 2)
    return [
      { modelo: M.corpoA, variacao: 0, divisao: "AB" },
      { modelo: M.corpoB, variacao: 1, divisao: "AB" },
    ];
  if (d === 3)
    return [M.empurrar, M.puxar, M.pernas].map((modelo) => ({
      modelo,
      variacao: 0,
      divisao: "ABC",
    }));
  if (d === 4)
    return [
      { modelo: M.superior, variacao: 0, divisao: "Superior/Inferior" },
      { modelo: M.inferior, variacao: 0, divisao: "Superior/Inferior" },
      { modelo: M.superior, variacao: 1, divisao: "Superior/Inferior" },
      { modelo: M.inferior, variacao: 1, divisao: "Superior/Inferior" },
    ];
  if (d === 5)
    return [
      { modelo: M.empurrar, variacao: 0, divisao: "Empurrar/Puxar/Pernas + Superior/Inferior" },
      { modelo: M.puxar, variacao: 0, divisao: "Empurrar/Puxar/Pernas + Superior/Inferior" },
      { modelo: M.pernas, variacao: 0, divisao: "Empurrar/Puxar/Pernas + Superior/Inferior" },
      { modelo: M.superior, variacao: 1, divisao: "Empurrar/Puxar/Pernas + Superior/Inferior" },
      { modelo: M.inferior, variacao: 1, divisao: "Empurrar/Puxar/Pernas + Superior/Inferior" },
    ];
  // 6 ou 7: empurrar/puxar/pernas duas vezes (o 7º dia fica de descanso).
  return [0, 1].flatMap((variacao) =>
    [M.empurrar, M.puxar, M.pernas].map((modelo) => ({
      modelo,
      variacao,
      divisao: "Empurrar/Puxar/Pernas",
    })),
  );
}

const QTD_EXERCICIOS: Record<Experiencia, number> = { iniciante: 5, intermediario: 6, avancado: 7 };

function series(exp: Experiencia, mecanica: Mecanica): number {
  if (exp === "iniciante") return 3;
  if (exp === "intermediario") return mecanica === "composto" ? 4 : 3;
  return mecanica === "composto" ? 4 : 3;
}

function repeticoes(objetivo: Objetivo, mecanica: Mecanica): [number, number] {
  const composto = mecanica === "composto";
  if (objetivo === "ganhar") return composto ? [6, 10] : [10, 12];
  if (objetivo === "perder") return composto ? [10, 12] : [12, 15];
  return composto ? [8, 12] : [10, 15];
}

function descanso(objetivo: Objetivo, mecanica: Mecanica): number {
  const composto = mecanica === "composto";
  if (objetivo === "perder") return composto ? 75 : 45;
  if (objetivo === "ganhar") return composto ? 120 : 60;
  return composto ? 90 : 60;
}

/** O exercício cabe no local (equipamento) e não força uma região com limitação. */
export function permitido(
  x: Pick<Exercicio, "equipamento" | "evita">,
  p: { local: Local; limitacoes: Limitacao[] },
): boolean {
  return (
    EQUIPAMENTO_POR_LOCAL[p.local].includes(x.equipamento) &&
    !x.evita.some((l) => p.limitacoes.includes(l))
  );
}

/** Ordem de preferência: iniciante na academia começa por máquina e halter (mais seguros). */
function preferencia(x: Exercicio, p: PerfilTreino): number {
  if (p.experiencia === "iniciante" && p.local === "academia" && x.mecanica === "composto")
    return x.equipamento === "maquina" ? 0 : x.equipamento === "halter" ? 1 : 2;
  return 0;
}

/** Minutos estimados de um dia: aquecimento + séries (40 s cada) + descansos + cardio. */
export function minutosEstimados(d: {
  itens: { series: number; descansoSeg: number }[];
  cardio?: { minutos: number } | null;
}): number {
  const seg = d.itens.reduce((s, i) => s + i.series * (40 + i.descansoSeg), 0);
  return Math.round(5 + seg / 60 + (d.cardio?.minutos ?? 0));
}

function cardioPara(p: PerfilTreino, diaIndice: number, totalDias: number): DiaGerado["cardio"] {
  const joelho = p.limitacoes.includes("joelho");
  const atividade =
    p.local === "academia"
      ? joelho
        ? "bicicleta"
        : "eliptico"
      : joelho
        ? "caminhada"
        : "caminhada_rapida";
  if (p.objetivo === "perder") return { atividade, minutos: p.minutosTreino >= 45 ? 20 : 10 };
  if (p.objetivo === "recompor" && (diaIndice === 0 || diaIndice === totalDias - 1))
    return { atividade, minutos: 10 };
  return null;
}

const NOMES_OBJ: Record<Objetivo, string> = {
  perder: "perder gordura",
  manter: "manter",
  ganhar: "ganhar massa",
  recompor: "recomposição",
};

/** Monta uma ficha a partir do perfil. Ponto de partida: a pessoa pode editar tudo depois. */
export function gerarFicha(p: PerfilTreino, biblioteca: Exercicio[]): FichaGerada {
  const plano = divisao(p.diasSemana);
  const letras = "ABCDEF";
  const dias = plano.map(({ modelo, variacao }, i): DiaGerado => {
    const usados = new Set<string>();
    const itens: ItemGerado[] = [];
    const repeticaoPadrao = new Map<Padrao, number>();
    for (const padrao of modelo.padroes) {
      const candidatos = biblioteca
        .filter((x) => x.padrao === padrao && permitido(x, p) && !usados.has(x.id))
        .sort((a, b) => preferencia(a, p) - preferencia(b, p));
      if (candidatos.length === 0) continue;
      // Variação B e padrão repetido no mesmo dia pegam o próximo da lista.
      const vez = repeticaoPadrao.get(padrao) ?? 0;
      repeticaoPadrao.set(padrao, vez + 1);
      const x = candidatos[(variacao + vez) % candidatos.length]!;
      usados.add(x.id);
      const [repMin, repMax] = ISOMETRICOS.has(x.id)
        ? [30, 45]
        : repeticoes(p.objetivo, x.mecanica);
      itens.push({
        exercicioId: x.id,
        nome: x.nome,
        grupo: x.grupo,
        mecanica: x.mecanica,
        series: series(p.experiencia, x.mecanica),
        repMin,
        repMax,
        cargaKg: null,
        descansoSeg: descanso(p.objetivo, x.mecanica),
        obs: ISOMETRICOS.has(x.id) ? "Segundos em vez de repetições." : null,
        biSet: null,
      });
      if (itens.length >= QTD_EXERCICIOS[p.experiencia]) break;
    }
    const dia: DiaGerado = {
      nome: `${letras[i]} — ${modelo.nome}`,
      foco: modelo.foco,
      itens,
      cardio: cardioPara(p, i, plano.length),
    };
    // Cabe no tempo: tira exercícios do fim (mínimo 3) e, se ainda passar, encurta o cardio.
    while (dia.itens.length > 3 && minutosEstimados(dia) > p.minutosTreino) dia.itens.pop();
    if (dia.cardio && minutosEstimados(dia) > p.minutosTreino) {
      const sobra = p.minutosTreino - minutosEstimados({ ...dia, cardio: null });
      dia.cardio = sobra >= 5 ? { ...dia.cardio, minutos: sobra } : null;
    }
    return dia;
  });
  return {
    nome: `${plano[0]!.divisao} — ${NOMES_OBJ[p.objetivo]}`,
    descricao: `${dias.length} ${dias.length === 1 ? "dia" : "dias"} por semana, gerada pelo seu perfil.`,
    dias,
  };
}

/** Exercícios para trocar: mesmo grupo (mesmo padrão primeiro), que caibam no local e limitações. */
export function sugerirTrocas(
  id: string,
  biblioteca: Exercicio[],
  p: { local: Local; limitacoes: Limitacao[] },
): Exercicio[] {
  const atual = biblioteca.find((x) => x.id === id);
  if (!atual) return [];
  return biblioteca
    .filter((x) => x.id !== id && x.grupo === atual.grupo && permitido(x, p))
    .sort((a, b) => Number(b.padrao === atual.padrao) - Number(a.padrao === atual.padrao));
}

export type SerieFeita = { cargaKg: number; reps: number; feita: boolean };

/**
 * Carga sugerida para a próxima vez. Bateu o topo das repetições em todas as séries feitas
 * → +2,5 kg (composto) ou +1 kg (isolado). Senão, repete a carga.
 */
export function sugerirCarga(
  item: { mecanica?: Mecanica | null; repMax: number; cargaKg?: number | null },
  ultima: SerieFeita[] | undefined,
): { cargaKg: number; subir: boolean } {
  const feitas = (ultima ?? []).filter((s) => s.feita);
  if (feitas.length === 0) return { cargaKg: item.cargaKg ?? 0, subir: false };
  const carga = Math.max(...feitas.map((s) => s.cargaKg));
  const bateu = feitas.every((s) => s.reps >= item.repMax);
  if (!bateu || carga <= 0) return { cargaKg: carga, subir: false };
  const passo = item.mecanica === "isolado" ? 1 : 2.5;
  return { cargaKg: Math.round((carga + passo) * 10) / 10, subir: true };
}

const umRM = (carga: number, reps: number) =>
  reps <= 0 || carga <= 0 ? 0 : reps === 1 ? carga : Math.round(carga * (1 + reps / 30) * 10) / 10;

type SessaoParaRecorde = {
  data: string | null;
  dados: { exercicios: { exercicioId: string; nome: string; series: SerieFeita[] }[] };
};

export type Recorde = {
  exercicioId: string;
  nome: string;
  umRM: number;
  cargaKg: number;
  reps: number;
  data: string | null;
};

/** Melhor série de cada exercício pelo 1RM estimado (Epley), ordenado pelo nome. */
export function recordes(sessoes: SessaoParaRecorde[]): Recorde[] {
  const melhor = new Map<string, Recorde>();
  for (const s of sessoes)
    for (const x of s.dados.exercicios)
      for (const serie of x.series) {
        if (!serie.feita) continue;
        const v = umRM(serie.cargaKg, serie.reps);
        if (v <= 0) continue;
        const atual = melhor.get(x.exercicioId);
        if (!atual || v > atual.umRM)
          melhor.set(x.exercicioId, {
            exercicioId: x.exercicioId,
            nome: x.nome,
            umRM: v,
            cargaKg: serie.cargaKg,
            reps: serie.reps,
            data: s.data,
          });
      }
  return [...melhor.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Volume (kg) de uma sessão: carga × repetições das séries feitas. */
export function volumeSessao(exercicios: { series: SerieFeita[] }[]): number {
  return exercicios.reduce(
    (s, x) => s + x.series.reduce((t, r) => t + (r.feita ? r.cargaKg * r.reps : 0), 0),
    0,
  );
}
