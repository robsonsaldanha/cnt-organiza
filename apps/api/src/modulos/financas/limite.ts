import { and, eq, gte, lt } from "drizzle-orm";
import type { Contexto } from "../../contexto.js";
import { cartaoRepasse, conta, lancamento, membro } from "../../db/schema.js";
import { naoExcluido } from "../../exclusao.js";
import { decifrar } from "../../seguranca/cifra.js";
import { criarAviso } from "../avisos/rotas.js";
import { em, decifrarCentavos, formatarReais, intervaloMes } from "./comum.js";

/**
 * Alerta de limite: despesa em cartão repassado que deixa o uso do mês do membro acima do
 * limite do repasse gera aviso para o membro e para os admins da família. Não bloqueia.
 * Rode dentro da transação que gravou o lançamento.
 */
export async function verificarLimite(
  ctx: Contexto,
  chave: Buffer,
  l: { familiaId: string; tipo: string; contaId: string | null; membroId: string; data: string },
  autor: string,
): Promise<void> {
  if (l.tipo !== "despesa" || !l.contaId) return;
  const [c] = await ctx.db
    .select({ id: conta.id, tipo: conta.tipo, nome: conta.nomeCifrado, dono: conta.donoMembroId })
    .from(conta)
    .where(eq(conta.id, l.contaId));
  if (!c || c.tipo !== "cartao_credito" || c.dono === l.membroId) return;
  const [r] = await ctx.db
    .select({ id: cartaoRepasse.id, limite: cartaoRepasse.limiteCifrado })
    .from(cartaoRepasse)
    .where(
      and(
        eq(cartaoRepasse.contaId, l.contaId),
        eq(cartaoRepasse.membroId, l.membroId),
        naoExcluido(cartaoRepasse),
      ),
    );
  if (!r) return;
  const mes = l.data.slice(0, 7);
  const { inicio, fim } = intervaloMes(mes);
  const doMes = await ctx.db
    .select({ id: lancamento.id, valor: lancamento.valorCifrado })
    .from(lancamento)
    .where(
      and(
        eq(lancamento.contaId, l.contaId),
        eq(lancamento.membroId, l.membroId),
        eq(lancamento.tipo, "despesa"),
        gte(lancamento.data, inicio),
        lt(lancamento.data, fim),
        naoExcluido(lancamento),
      ),
    );
  const usado = doMes.reduce(
    (s, x) => s + decifrarCentavos(chave, x.valor, em("lancamento", x.id)("valor_cifrado")),
    0,
  );
  const limite = decifrarCentavos(chave, r.limite, em("cartao_repasse", r.id)("limite_cifrado"));
  if (usado <= limite) return;

  const pessoas = await ctx.db
    .select({ id: membro.id, usuarioId: membro.usuarioId, papel: membro.papel })
    .from(membro)
    .where(and(eq(membro.familiaId, l.familiaId), naoExcluido(membro)));
  const destino = new Set(
    pessoas
      .filter((p) => p.id === l.membroId || p.papel === "admin_familia")
      .map((p) => p.usuarioId),
  );
  const nome = decifrar(chave, c.nome, em("conta", c.id)("nome_cifrado"));
  const [ano, m] = mes.split("-");
  const texto = `Limite do cartão ${nome} ultrapassado em ${m}/${ano}: ${formatarReais(usado)} usados de ${formatarReais(limite)}.`;
  for (const usuarioId of destino) {
    await criarAviso(ctx, {
      usuarioId,
      familiaId: l.familiaId,
      tipo: "limite_cartao",
      texto,
      criadoPor: autor,
    });
  }
}
