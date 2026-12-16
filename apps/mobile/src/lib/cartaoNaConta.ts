import type { Conta } from "./financas";

/**
 * Cartão de crédito "dentro" de uma conta corrente: no formulário de lançamento a pessoa
 * escolhe a conta e depois Débito ou Crédito; Crédito grava no cartão vinculado.
 */

/** Cartão vinculado à conta, se houver. */
export function cartaoDaConta(contas: Conta[], contaId: string | null): Conta | undefined {
  if (!contaId) return undefined;
  return contas.find((c) => c.tipo === "cartao_credito" && c.contaVinculadaId === contaId);
}

function vinculadoVisivel(contas: Conta[], c: Conta): boolean {
  return (
    c.tipo === "cartao_credito" &&
    !!c.contaVinculadaId &&
    contas.some((x) => x.id === c.contaVinculadaId)
  );
}

/** Opções de "Pago com": o cartão que está dentro de uma conta aparece pela própria conta. */
export function contasParaPagar(contas: Conta[]): Conta[] {
  return contas.filter((c) => !vinculadoVisivel(contas, c));
}

/** Converte a conta gravada (pode ser o cartão) em conta mostrada + Débito/Crédito. */
export function lerEscolha(
  contas: Conta[],
  contaId: string | null,
): { base: string | null; credito: boolean } {
  const c = contas.find((x) => x.id === contaId);
  if (c && vinculadoVisivel(contas, c)) return { base: c.contaVinculadaId!, credito: true };
  return { base: contaId, credito: false };
}
