import type { ContaPagar, Lancamento } from "./financas";

export type ItemDoDia = { tipo: "lancamento"; l: Lancamento } | { tipo: "previsto"; v: ContaPagar };
type Filtro = "todos" | "familia" | "individual";

/**
 * Junta lançamentos (dinheiro que já se moveu) e vencimentos pendentes do mês ("previstos")
 * por dia, do mais recente para o mais antigo. No dia, os lançamentos vêm antes dos previstos.
 * Previstos não entram em nenhum total.
 */
export function juntarPorDia(
  lancamentos: Lancamento[],
  vencimentos: ContaPagar[],
  filtro: Filtro,
): [string, ItemDoDia[]][] {
  const passa = (escopo: string) => filtro === "todos" || escopo === filtro;
  const itens: (ItemDoDia & { data: string })[] = [
    ...lancamentos
      .filter((l) => passa(l.escopo))
      .map((l) => ({ tipo: "lancamento" as const, l, data: l.data })),
    ...vencimentos
      .filter((v) => v.status === "pendente" && passa(v.escopo))
      .map((v) => ({ tipo: "previsto" as const, v, data: v.vencimento })),
  ];
  itens.sort((a, b) =>
    a.data !== b.data
      ? b.data.localeCompare(a.data)
      : a.tipo === b.tipo
        ? 0
        : a.tipo === "lancamento"
          ? -1
          : 1,
  );
  const grupos = new Map<string, ItemDoDia[]>();
  for (const { data, ...item } of itens) grupos.set(data, [...(grupos.get(data) ?? []), item]);
  return [...grupos.entries()];
}
