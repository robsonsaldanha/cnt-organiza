import type {
  Atividade,
  Objetivo,
  PerfilCalculo,
  Ritmo,
  Sexo,
} from "@organiza/shared/src/fitness/calculos";
import type {
  Equipamento,
  Experiencia,
  FonteAlimento,
  Grupo,
  Limitacao,
  Local,
  Mecanica,
} from "@organiza/shared/src/fitness/listas";
import { calcularMetas } from "@organiza/shared/src/fitness/calculos";
import { api } from "./api";

/** Fitness: dados de saúde, só da própria pessoa (a API não devolve os de mais ninguém). */

export type Registro<T> = { id: string; tipo: string; data: string | null; dados: T };

export type Refeicao = { id: string; nome: string };
export type RefAlimento = { fonte: FonteAlimento; id: string };
export type Hora = string; // "HH:MM"

export type Perfil = {
  sexo: Sexo;
  nascimento: string;
  alturaCm: number;
  pesoKg: number;
  atividade: Atividade;
  objetivo: Objetivo;
  ritmo: Ritmo;
  experiencia: Experiencia;
  diasSemana: number;
  minutosTreino: number;
  local: Local;
  limitacoes: Limitacao[];
  manual?: {
    kcal?: number | null;
    proteinaG?: number | null;
    carboidratoG?: number | null;
    gorduraG?: number | null;
    aguaMl?: number | null;
  } | null;
  somarTreino?: boolean;
  fichaAtivaId?: string | null;
  refeicoes?: Refeicao[] | null;
  favoritos?: RefAlimento[] | null;
  lembretes?: {
    treino?: { ativo: boolean; hora: Hora; dias: number[] } | null;
    refeicoes?: { ativo: boolean; horarios: Hora[] } | null;
    agua?: { ativo: boolean; de: Hora; ate: Hora; intervaloMin: number } | null;
    pesagem?: { ativo: boolean; diaSemana: number; hora: Hora } | null;
  } | null;
  avisoAceitoEm?: string | null;
};

export type Medida = {
  pesoKg?: number | null;
  cinturaCm?: number | null;
  quadrilCm?: number | null;
  peitoCm?: number | null;
  bracoCm?: number | null;
  coxaCm?: number | null;
  pescocoCm?: number | null;
  gorduraPct?: number | null;
  obs?: string | null;
};

export type ExercicioProprio = {
  nome: string;
  grupo: Grupo;
  secundarios: Grupo[];
  equipamento: Equipamento;
  mecanica: Mecanica;
  instrucoes?: string | null;
  dicas?: string | null;
};

export type ItemFicha = {
  exercicioId: string;
  nome: string;
  grupo?: Grupo | null;
  mecanica?: Mecanica | null;
  series: number;
  repMin: number;
  repMax: number;
  cargaKg?: number | null;
  descansoSeg: number;
  obs?: string | null;
  biSet?: number | null;
};
export type DiaFicha = {
  nome: string;
  foco?: string | null;
  itens: ItemFicha[];
  cardio?: { atividade: string; minutos: number } | null;
};
export type Ficha = { nome: string; descricao?: string | null; dias: DiaFicha[] };

export type SerieFeita = { cargaKg: number; reps: number; feita: boolean };
export type Sessao = {
  fichaId?: string | null;
  diaIndice?: number | null;
  nomeDia?: string | null;
  inicio?: string | null;
  duracaoSeg: number;
  exercicios: {
    exercicioId: string;
    nome: string;
    grupo?: Grupo | null;
    mecanica?: Mecanica | null;
    repMax?: number | null;
    series: SerieFeita[];
  }[];
  cardio: { atividade: string; minutos: number; kcal: number }[];
  kcal: number;
  volumeKg: number;
  obs?: string | null;
};

export type Nutrientes = {
  kcal: number;
  proteinaG: number;
  carboidratoG: number;
  gorduraG: number;
  fibraG?: number | null;
  sodioMg?: number | null;
};
export type AlimentoProprio = Nutrientes & {
  nome: string;
  medidas: { nome: string; gramas: number }[];
};
export type ItemComida = Nutrientes & {
  ref: RefAlimento;
  nome: string;
  gramas: number;
  medida?: { nome: string; quantidade: number } | null;
};
export type Diario = ItemComida & { refeicao: string };
export type Receita = {
  nome: string;
  porcoes: number;
  ingredientes: ItemComida[];
  preparo?: string | null;
};
export type PlanoAlimentar = { nome: string; itens: (ItemComida & { refeicao: string })[] };
export type Agua = { ml: number };

type Tipos = {
  medida: Medida;
  exercicio: ExercicioProprio;
  ficha: Ficha;
  sessao: Sessao;
  alimento: AlimentoProprio;
  diario: Diario;
  receita: Receita;
  plano: PlanoAlimentar;
  agua: Agua;
};
export type TipoLivre = Exclude<keyof Tipos, "agua">;

export const REFEICOES_PADRAO: Refeicao[] = [
  { id: "cafe", nome: "Café da manhã" },
  { id: "lanche_manha", nome: "Lanche da manhã" },
  { id: "almoco", nome: "Almoço" },
  { id: "lanche_tarde", nome: "Lanche da tarde" },
  { id: "jantar", nome: "Jantar" },
  { id: "ceia", nome: "Ceia" },
];

export const AVISO_SAUDE =
  "O CNT Organiza não substitui médico, nutricionista ou educador físico. As metas são estimativas para pessoas adultas e saudáveis. Gestantes, menores de 18 anos e quem tem alguma condição de saúde devem procurar um profissional antes de mudar a alimentação ou começar a treinar.";

const base = (fid: string) => `/api/familias/${fid}/fitness`;

export const fit = {
  base,
  perfil: (fid: string) => api<Registro<Perfil | null>>(`${base(fid)}/perfil`),
  salvarPerfil: (fid: string, p: Perfil) =>
    api<Registro<Perfil>>(`${base(fid)}/perfil`, { metodo: "PUT", corpo: p }),
  listar: <K extends keyof Tipos>(fid: string, tipo: K, de?: string, ate?: string) => {
    const q = [de && `de=${de}`, ate && `ate=${ate}`].filter(Boolean).join("&");
    return api<Registro<Tipos[K]>[]>(`${base(fid)}/${tipo}${q ? `?${q}` : ""}`);
  },
  um: <K extends keyof Tipos>(fid: string, tipo: K, id: string) =>
    api<Registro<Tipos[K]>>(`${base(fid)}/${tipo}/${id}`),
  criar: <K extends TipoLivre>(fid: string, tipo: K, dados: Tipos[K], data?: string | null) =>
    api<Registro<Tipos[K]>>(`${base(fid)}/${tipo}`, { corpo: { data, dados } }),
  salvar: <K extends TipoLivre>(
    fid: string,
    tipo: K,
    id: string,
    dados: Tipos[K],
    data?: string | null,
  ) =>
    api<Registro<Tipos[K]>>(`${base(fid)}/${tipo}/${id}`, {
      metodo: "PUT",
      corpo: data === undefined ? { dados } : { data, dados },
    }),
  excluir: (fid: string, tipo: keyof Tipos, id: string) =>
    api<void>(`${base(fid)}/${tipo}/${id}`, { metodo: "DELETE" }),
  agua: (fid: string, data: string, ml: number) =>
    api<Registro<Agua>>(`${base(fid)}/agua/${data}`, { metodo: "PUT", corpo: { ml } }),
  /** Busca na Tabela TACO (dado público de referência). */
  taco: (q: string) => api<AlimentoTaco[]>(`/api/fitness/taco?q=${encodeURIComponent(q)}`),
  tacoPorId: (id: number | string) => api<AlimentoTaco>(`/api/fitness/taco/${id}`),
};

export type AlimentoTaco = Nutrientes & { id: number; nome: string; grupo: string };

export const FONTE_TACO =
  "Valores por 100 g: Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/Unicamp, 2011. Medidas caseiras são aproximadas.";

/** Metas do dia (calorias somam o treino do dia se a pessoa escolheu) a partir do perfil. */
export function metasDoDia(
  perfil: Perfil,
  medidas: Registro<Medida>[],
  sessoesDoDia: Registro<Sessao>[],
  data: string,
) {
  const peso = pesoAtual(perfil, medidas);
  const metas = calcularMetas(paraCalculo(perfil, peso), data);
  const kcalTreino = sessoesDoDia.reduce((s, x) => s + (x.dados.kcal ?? 0), 0);
  return {
    ...metas,
    peso,
    kcalTreino,
    metaKcal: metas.kcal + (perfil.somarTreino ? kcalTreino : 0),
  };
}

/** Peso mais recente: a última pesagem registrada; sem pesagem, o do perfil. */
export function pesoAtual(perfil: Perfil, medidas: Registro<Medida>[]): number {
  const comPeso = medidas
    .filter((m) => m.dados.pesoKg != null && m.data)
    .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
  return comPeso[0]?.dados.pesoKg ?? perfil.pesoKg;
}

export function paraCalculo(perfil: Perfil, peso: number): PerfilCalculo {
  return { ...perfil, pesoKg: peso, manual: perfil.manual ?? null } as PerfilCalculo;
}

/** Número em pt-BR com até `casas` decimais. */
export function num(n: number | null | undefined, casas = 1): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("pt-BR", { maximumFractionDigits: casas });
}

/** Lê número digitado com vírgula ou ponto. */
export function lerNum(t: string): number | null {
  const s = t.trim().replace(/\s/g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Ids de ficha/receita... vindos da API, sempre UUID. */
export const somaDia = (itens: Nutrientes[]): Nutrientes =>
  itens.reduce(
    (s, i) => ({
      kcal: s.kcal + i.kcal,
      proteinaG: s.proteinaG + i.proteinaG,
      carboidratoG: s.carboidratoG + i.carboidratoG,
      gorduraG: s.gorduraG + i.gorduraG,
      fibraG: (s.fibraG ?? 0) + (i.fibraG ?? 0),
      sodioMg: (s.sodioMg ?? 0) + (i.sodioMg ?? 0),
    }),
    { kcal: 0, proteinaG: 0, carboidratoG: 0, gorduraG: 0, fibraG: 0, sodioMg: 0 },
  );

/** Soma dias a uma data `AAAA-MM-DD`. */
export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
