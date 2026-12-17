/** Listas fixas do Fitness (fonte oficial; a API mantém uma cópia testada em `fitness/esquemas.ts`). */

export const EXPERIENCIAS = ["iniciante", "intermediario", "avancado"] as const;
export const LOCAIS = ["academia", "casa_halteres", "peso_corpo"] as const;
export const LIMITACOES = [
  "joelho",
  "ombro",
  "lombar",
  "punho",
  "cotovelo",
  "quadril",
  "tornozelo",
  "pescoco",
] as const;
export const GRUPOS = [
  "peito",
  "costas",
  "ombros",
  "biceps",
  "triceps",
  "antebraco",
  "quadriceps",
  "posterior",
  "gluteos",
  "panturrilha",
  "abdomen",
  "lombar",
  "corpo_todo",
  "cardio",
] as const;
export const EQUIPAMENTOS = [
  "barra",
  "halter",
  "maquina",
  "polia",
  "peso_corpo",
  "kettlebell",
  "elastico",
  "banco",
  "outro",
] as const;
export const MECANICAS = ["composto", "isolado"] as const;
export const FONTES_ALIMENTO = ["taco", "proprio", "receita"] as const;

export type Experiencia = (typeof EXPERIENCIAS)[number];
export type Local = (typeof LOCAIS)[number];
export type Limitacao = (typeof LIMITACOES)[number];
export type Grupo = (typeof GRUPOS)[number];
export type Equipamento = (typeof EQUIPAMENTOS)[number];
export type Mecanica = (typeof MECANICAS)[number];
export type FonteAlimento = (typeof FONTES_ALIMENTO)[number];

export const NOMES_EXPERIENCIA: Record<Experiencia, string> = {
  iniciante: "Iniciante (menos de 6 meses)",
  intermediario: "Intermediário (6 meses a 2 anos)",
  avancado: "Avançado (mais de 2 anos)",
};
export const NOMES_LOCAL: Record<Local, string> = {
  academia: "Academia completa",
  casa_halteres: "Casa com halteres",
  peso_corpo: "Só peso do corpo",
};
export const NOMES_LIMITACAO: Record<Limitacao, string> = {
  joelho: "Joelho",
  ombro: "Ombro",
  lombar: "Lombar",
  punho: "Punho",
  cotovelo: "Cotovelo",
  quadril: "Quadril",
  tornozelo: "Tornozelo",
  pescoco: "Pescoço",
};
export const NOMES_GRUPO: Record<Grupo, string> = {
  peito: "Peito",
  costas: "Costas",
  ombros: "Ombros",
  biceps: "Bíceps",
  triceps: "Tríceps",
  antebraco: "Antebraço",
  quadriceps: "Quadríceps",
  posterior: "Posterior de coxa",
  gluteos: "Glúteos",
  panturrilha: "Panturrilha",
  abdomen: "Abdômen",
  lombar: "Lombar",
  corpo_todo: "Corpo todo",
  cardio: "Cardio",
};
export const NOMES_EQUIPAMENTO: Record<Equipamento, string> = {
  barra: "Barra",
  halter: "Halteres",
  maquina: "Máquina",
  polia: "Polia / cabo",
  peso_corpo: "Peso do corpo",
  kettlebell: "Kettlebell",
  elastico: "Elástico",
  banco: "Banco",
  outro: "Outro",
};
