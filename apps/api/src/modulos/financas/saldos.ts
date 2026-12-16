import { and, eq, inArray, or } from "drizzle-orm";
import type { Contexto } from "../../contexto.js";
import { lancamento } from "../../db/schema.js";
import { naoExcluido } from "../../exclusao.js";
import { em, decifrarCentavos, intervaloMes } from "./comum.js";
import type { TipoLancamento } from "./listas.js";

export type Movimento = {
  tipo: TipoLancamento;
  valor: number;
  contaId: string | null;
  contaDestinoId: string | null;
  data: string;
  membroId: string;
};

/** Lançamentos ativos que tocam as contas (origem ou destino), com valor decifrado. */
export async function movimentosDasContas(
  ctx: Contexto,
  chave: Buffer,
  fid: string,
  contaIds: string[],
): Promise<Movimento[]> {
  if (contaIds.length === 0) return [];
  const linhas = await ctx.db
    .select({
      id: lancamento.id,
      tipo: lancamento.tipo,
      valor: lancamento.valorCifrado,
      contaId: lancamento.contaId,
      contaDestinoId: lancamento.contaDestinoId,
      data: lancamento.data,
      membroId: lancamento.membroId,
    })
    .from(lancamento)
    .where(
      and(
        eq(lancamento.familiaId, fid),
        naoExcluido(lancamento),
        or(inArray(lancamento.contaId, contaIds), inArray(lancamento.contaDestinoId, contaIds)),
      ),
    );
  return linhas.map(({ id, ...l }) => ({
    ...l,
    valor: decifrarCentavos(chave, l.valor, em("lancamento", id)("valor_cifrado")),
  }));
}

/** Saldo = inicial + receitas − despesas − transferências que saem + transferências que entram. */
export function calcularSaldo(contaId: string, inicial: number, movs: Movimento[]): number {
  let saldo = inicial;
  for (const m of movs) {
    if (m.contaId === contaId) {
      if (m.tipo === "receita") saldo += m.valor;
      else saldo -= m.valor; // despesa ou transferência saindo
    }
    if (m.tipo === "transferencia" && m.contaDestinoId === contaId) saldo += m.valor;
  }
  return saldo;
}

/** Compras (despesas) no cartão no mês, opcionalmente só de um membro. */
export function usadoNoMes(
  contaId: string,
  mes: string,
  movs: Movimento[],
  membroId?: string,
): number {
  const { inicio, fim } = intervaloMes(mes);
  return movs
    .filter(
      (m) =>
        m.tipo === "despesa" &&
        m.contaId === contaId &&
        m.data >= inicio &&
        m.data < fim &&
        (!membroId || m.membroId === membroId),
    )
    .reduce((s, m) => s + m.valor, 0);
}
