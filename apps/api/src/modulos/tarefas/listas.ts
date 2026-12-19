/**
 * Listas fixas de tarefas. Fonte oficial: `packages/shared/src/tarefas.ts`.
 * A API mantém esta cópia porque roda o JavaScript compilado (`dist/`);
 * `test/listas.test.ts` garante que as duas ficam iguais.
 */
export const PRIORIDADES = ["nenhuma", "baixa", "media", "alta"] as const;
export const STATUS_TAREFA = ["aberta", "concluida", "pulada"] as const;
export const VISOES_LISTA = ["lista", "kanban"] as const;
export const TIPOS_REPETICAO = ["diaria", "semanal", "mensal", "anual"] as const;
export const BASES_REPETICAO = ["prevista", "conclusao"] as const;
export const TIPOS_TAREFA = ["comum", "mercado"] as const;
export const UNIDADES_MERCADO = ["un", "kg", "g", "L", "ml", "pct", "cx", "dz"] as const;

export type Prioridade = (typeof PRIORIDADES)[number];
export type StatusTarefa = (typeof STATUS_TAREFA)[number];
export type VisaoLista = (typeof VISOES_LISTA)[number];
export type TipoRepeticao = (typeof TIPOS_REPETICAO)[number];
export type BaseRepeticao = (typeof BASES_REPETICAO)[number];
export type TipoTarefa = (typeof TIPOS_TAREFA)[number];
export type UnidadeMercado = (typeof UNIDADES_MERCADO)[number];
