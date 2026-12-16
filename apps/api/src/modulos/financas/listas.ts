/**
 * Listas fixas de finanças. Fonte oficial: `packages/shared/src/financas.ts`.
 * A API mantém esta cópia porque roda o JavaScript compilado (`dist/`) e o pacote shared é
 * publicado como TypeScript puro; `test/listas.test.ts` garante que as duas ficam iguais.
 */
export const BANCOS = ["nubank", "itau", "mercado_pago", "c6", "caixa", "outro"] as const;
export const METODOS = ["pix", "boleto", "credito", "debito", "dinheiro", "transferencia"] as const;
export const TIPOS_CONTA = [
  "corrente",
  "poupanca",
  "carteira",
  "dinheiro",
  "cartao_credito",
] as const;
export const TIPOS_LANCAMENTO = ["despesa", "receita", "transferencia"] as const;
export const TIPOS_CATEGORIA = ["despesa", "receita"] as const;
export const ESCOPOS = ["familia", "individual"] as const;
export const ORIGENS = ["manual", "notificacao", "importacao", "conta_pagar"] as const;
export const STATUS_CONTA_PAGAR = ["pendente", "paga", "descartada"] as const;
export const RECORRENCIAS = ["nenhuma", "mensal", "anual"] as const;
export const STATUS_SUGESTAO = ["pendente", "confirmada", "descartada"] as const;
export const TIPOS_COMPROMISSO = ["unico", "parcelado", "recorrente"] as const;
export const PERIODICIDADES = ["mensal", "anual"] as const;
export const AO_TERMINAR = ["encerrar", "renovar", "reajustar"] as const;
export const STATUS_COMPROMISSO = ["ativo", "encerrado"] as const;

export type Banco = (typeof BANCOS)[number];
export type Metodo = (typeof METODOS)[number];
export type TipoConta = (typeof TIPOS_CONTA)[number];
export type TipoLancamento = (typeof TIPOS_LANCAMENTO)[number];
export type Escopo = (typeof ESCOPOS)[number];
