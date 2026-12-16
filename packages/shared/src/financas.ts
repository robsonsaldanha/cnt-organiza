import { z } from "zod";

/**
 * Listas fixas do módulo de finanças (sem texto livre). A API mantém uma cópia em
 * `apps/api/src/modulos/financas/listas.ts` (um teste garante que as duas são iguais).
 */
export const BANCOS = ["nubank", "itau", "mercado_pago", "c6", "caixa", "outro"] as const;
export type Banco = (typeof BANCOS)[number];
export const bancoSchema = z.enum(BANCOS);

export const METODOS = ["pix", "boleto", "credito", "debito", "dinheiro", "transferencia"] as const;
export type Metodo = (typeof METODOS)[number];
export const metodoSchema = z.enum(METODOS);

export const TIPOS_CONTA = [
  "corrente",
  "poupanca",
  "carteira",
  "dinheiro",
  "cartao_credito",
] as const;
export type TipoConta = (typeof TIPOS_CONTA)[number];
export const tipoContaSchema = z.enum(TIPOS_CONTA);

export const TIPOS_LANCAMENTO = ["despesa", "receita", "transferencia"] as const;
export type TipoLancamento = (typeof TIPOS_LANCAMENTO)[number];
export const tipoLancamentoSchema = z.enum(TIPOS_LANCAMENTO);

export const TIPOS_CATEGORIA = ["despesa", "receita"] as const;
export type TipoCategoria = (typeof TIPOS_CATEGORIA)[number];
export const tipoCategoriaSchema = z.enum(TIPOS_CATEGORIA);

export const ESCOPOS = ["familia", "individual"] as const;
export type Escopo = (typeof ESCOPOS)[number];
export const escopoSchema = z.enum(ESCOPOS);

export const ORIGENS = ["manual", "notificacao", "importacao", "conta_pagar"] as const;
export type Origem = (typeof ORIGENS)[number];

export const STATUS_CONTA_PAGAR = ["pendente", "paga", "descartada"] as const;
export type StatusContaPagar = (typeof STATUS_CONTA_PAGAR)[number];

export const RECORRENCIAS = ["nenhuma", "mensal", "anual"] as const;
export type Recorrencia = (typeof RECORRENCIAS)[number];

export const STATUS_SUGESTAO = ["pendente", "confirmada", "descartada"] as const;
export type StatusSugestao = (typeof STATUS_SUGESTAO)[number];

/** Compromisso: o que se paga (aluguel, internet, financiamento). Cada data é um vencimento. */
export const TIPOS_COMPROMISSO = ["unico", "parcelado", "recorrente"] as const;
export const PERIODICIDADES = ["mensal", "anual"] as const;
export const AO_TERMINAR = ["encerrar", "renovar", "reajustar"] as const;
export const STATUS_COMPROMISSO = ["ativo", "encerrado"] as const;
export type TipoCompromisso = (typeof TIPOS_COMPROMISSO)[number];
export type Periodicidade = (typeof PERIODICIDADES)[number];
export type AoTerminar = (typeof AO_TERMINAR)[number];
export type StatusCompromisso = (typeof STATUS_COMPROMISSO)[number];

/** Rótulos para exibir (pt-BR). */
export const NOMES_BANCOS: Record<Banco, string> = {
  nubank: "Nubank",
  itau: "Itaú",
  mercado_pago: "Mercado Pago",
  c6: "C6 Bank",
  caixa: "Caixa",
  outro: "Outro",
};

export const NOMES_METODOS: Record<Metodo, string> = {
  pix: "PIX",
  boleto: "Boleto",
  credito: "Crédito",
  debito: "Débito",
  dinheiro: "Dinheiro",
  transferencia: "Transferência",
};

export const NOMES_TIPOS_CONTA: Record<TipoConta, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira digital",
  dinheiro: "Dinheiro",
  cartao_credito: "Cartão de crédito",
};
