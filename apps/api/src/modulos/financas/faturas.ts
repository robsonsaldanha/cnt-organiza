import { and, eq, inArray } from "drizzle-orm";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, type Contexto } from "../../contexto.js";
import { conta, contaPagar, lancamento } from "../../db/schema.js";
import { naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { cifrarCentavos, decifrarCentavos, em } from "./comum.js";
import { faturasPrevistas } from "./faturas-previstas.js";
import { contaPagarParaApi, type LinhaContaPagar } from "./contas-pagar.js";
import type { AcessoFin } from "./visibilidade.js";

function ultimoDia(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

function proximoMes(ano: number, mes: number): [number, number] {
  return mes === 12 ? [ano + 1, 1] : [ano, mes + 1];
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/**
 * Data de vencimento da fatura onde cai uma compra feita em `data`.
 * Compra até o dia do fechamento entra na fatura que fecha nesse mês; depois, na seguinte.
 * Vencimento depois do fechamento vence no mesmo mês; antes (ou igual), no mês seguinte.
 * Sem dia de fechamento, o cartão fecha 7 dias antes do vencimento.
 * Dia 31 em mês curto vira o último dia do mês.
 */
export function vencimentoDaFatura(
  data: string,
  diaFechamento: number | null,
  diaVencimento: number,
): string {
  const fech = diaFechamento ?? (diaVencimento > 7 ? diaVencimento - 7 : diaVencimento + 23);
  let ano = Number(data.slice(0, 4));
  let mes = Number(data.slice(5, 7));
  const dia = Number(data.slice(8, 10));
  if (dia > Math.min(fech, ultimoDia(ano, mes))) [ano, mes] = proximoMes(ano, mes);
  if (diaVencimento <= fech) [ano, mes] = proximoMes(ano, mes);
  const d = Math.min(diaVencimento, ultimoDia(ano, mes));
  return `${ano}-${doisDigitos(mes)}-${doisDigitos(d)}`;
}

/** Vencimento da fatura do mês `AAAA-MM` (dia 31 vira o último dia do mês). */
export function vencimentoDoMes(mes: string, diaVencimento: number): string {
  const d = Math.min(diaVencimento, ultimoDia(Number(mes.slice(0, 4)), Number(mes.slice(5, 7))));
  return `${mes}-${doisDigitos(d)}`;
}

type LinhaCartao = typeof conta.$inferSelect;

const jaSincronizados = new WeakSet<AcessoFin>();

/**
 * Mantém uma conta a pagar por fatura de cada cartão (uma por mês de vencimento), com o valor
 * das compras (despesas menos estornos) e da fatura inicial. Faturas pendentes acompanham as
 * compras; pagas ficam como estão; fatura que zera é descartada (e volta se ganhar compras).
 * Idempotente: roda nas leituras, uma vez por requisição.
 */
export async function sincronizarFaturas(ctx: Contexto, acc: AcessoFin): Promise<void> {
  if (jaSincronizados.has(acc)) return;
  jaSincronizados.add(acc);
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await sincronizarAgora(ctx, acc);
    } catch (e) {
      // Leituras simultâneas podem colidir: tenta de novo; se insistir, a próxima completa.
      if (tentativa >= 3) {
        console.error("sincronizar faturas falhou:", (e as Error).message);
        return;
      }
    }
  }
}

async function sincronizarAgora(ctx: Contexto, acc: AcessoFin): Promise<void> {
  const cartoes = await ctx.db
    .select()
    .from(conta)
    .where(and(eq(conta.familiaId, acc.fid), eq(conta.tipo, "cartao_credito")));
  if (!cartoes.length) return;
  const ids = cartoes.map((c) => c.id);
  const compras = await ctx.db
    .select({
      id: lancamento.id,
      tipo: lancamento.tipo,
      valor: lancamento.valorCifrado,
      data: lancamento.data,
      contaId: lancamento.contaId,
    })
    .from(lancamento)
    .where(
      and(
        eq(lancamento.familiaId, acc.fid),
        naoExcluido(lancamento),
        inArray(lancamento.contaId, ids),
        inArray(lancamento.tipo, ["despesa", "receita"]),
      ),
    );
  const previstas = await faturasPrevistas(ctx, acc.chave, acc.fid, ids);
  const existentes = await ctx.db
    .select()
    .from(contaPagar)
    .where(and(eq(contaPagar.familiaId, acc.fid), inArray(contaPagar.cartaoId, ids)));

  for (const c of cartoes) {
    const totais = new Map<string, { vencimento: string; total: number }>();
    if (!c.excluidoEm && c.diaVencimento) {
      const somar = (vencimento: string, valor: number) => {
        const mes = vencimento.slice(0, 7);
        const t = totais.get(mes) ?? { vencimento, total: 0 };
        t.total += valor;
        totais.set(mes, t);
      };
      for (const l of compras) {
        if (l.contaId !== c.id) continue;
        const valor = decifrarCentavos(acc.chave, l.valor, em("lancamento", l.id)("valor_cifrado"));
        somar(
          vencimentoDaFatura(l.data, c.diaFechamento, c.diaVencimento),
          l.tipo === "despesa" ? valor : -valor,
        );
      }
      for (const p of previstas.get(c.id) ?? [])
        somar(vencimentoDoMes(p.mes, c.diaVencimento), p.valorCentavos);
      if (c.faturaInicialCifrado && c.faturaInicialVencimento)
        somar(
          c.faturaInicialVencimento,
          decifrarCentavos(
            acc.chave,
            c.faturaInicialCifrado,
            em("conta", c.id)("fatura_inicial_cifrado"),
          ),
        );
    }
    const doCartao = existentes.filter((e) => e.cartaoId === c.id && !e.excluidoEm);
    const meses = new Set([...totais.keys(), ...doCartao.map((e) => e.faturaMes!)]);
    for (const mes of meses) {
      const alvo = totais.get(mes);
      const total = Math.max(0, alvo?.total ?? 0);
      const atual = doCartao.find((e) => e.faturaMes === mes);
      if (!atual) {
        if (total > 0 && alvo) await criarFatura(ctx, acc, c, mes, alvo.vencimento, total);
        continue;
      }
      if (atual.status === "paga") continue;
      await ajustarFatura(ctx, acc, c, atual, total, alvo?.vencimento);
    }
  }
}

function nomeDoCartao(chave: Buffer, c: LinhaCartao): string {
  return decifrar(chave, c.nomeCifrado, em("conta", c.id)("nome_cifrado"));
}

async function criarFatura(
  ctx: Contexto,
  acc: AcessoFin,
  c: LinhaCartao,
  mes: string,
  vencimento: string,
  total: number,
) {
  const id = novoId();
  const local = em("conta_pagar", id);
  const agora = ctx.agora();
  const linha: LinhaContaPagar = {
    id,
    familiaId: acc.fid,
    membroId: c.donoMembroId,
    descricaoCifrado: cifrar(
      acc.chave,
      `Fatura ${nomeDoCartao(acc.chave, c)}`,
      local("descricao_cifrado"),
    ),
    favorecidoCifrado: null,
    categoriaId: null,
    valorCifrado: cifrarCentavos(acc.chave, total, local("valor_cifrado")),
    vencimento,
    status: "pendente",
    recorrencia: "nenhuma",
    grupoId: null,
    parcelaNumero: null,
    parcelaTotal: null,
    contaId: c.contaVinculadaId,
    metodo: null,
    pagoPorMembroId: null,
    escopo: c.conjunta ? "familia" : "individual",
    lancamentoId: null,
    lembreteDias: 2,
    compromissoId: null,
    ciclo: null,
    cartaoId: c.id,
    faturaMes: mes,
    // Gerada pelo sistema (como os vencimentos de compromissos): sem autor.
    criadoEm: agora,
    criadoPor: null,
    atualizadoEm: agora,
    atualizadoPor: null,
    excluidoEm: null,
    excluidoPor: null,
  };
  await emTransacao(ctx, async (ctx) => {
    // IGNORE: o índice único (cartão, mês) barra a fatura repetida de leituras simultâneas.
    const [r] = await ctx.db.insert(contaPagar).ignore().values(linha);
    if (r.affectedRows !== 1) return;
    await registrarAuditoria(ctx.db, acc.chave, {
      acao: "incluir",
      entidade: "conta_pagar",
      entidadeId: id,
      familiaId: acc.fid,
      depois: contaPagarParaApi(acc.chave, linha),
    });
  });
}

async function ajustarFatura(
  ctx: Contexto,
  acc: AcessoFin,
  c: LinhaCartao,
  atual: LinhaContaPagar,
  total: number,
  vencimento: string | undefined,
) {
  const local = em("conta_pagar", atual.id);
  const valorAtual = atual.valorCifrado
    ? decifrarCentavos(acc.chave, atual.valorCifrado, local("valor_cifrado"))
    : 0;
  const status = total > 0 ? ("pendente" as const) : ("descartada" as const);
  const novoVenc = vencimento ?? atual.vencimento;
  const escopo = c.conjunta ? ("familia" as const) : ("individual" as const);
  if (
    valorAtual === total &&
    atual.status === status &&
    atual.vencimento === novoVenc &&
    atual.membroId === c.donoMembroId &&
    atual.escopo === escopo
  )
    return;
  const campos = {
    valorCifrado: cifrarCentavos(acc.chave, total, local("valor_cifrado")),
    status,
    vencimento: novoVenc,
    membroId: c.donoMembroId,
    escopo,
    atualizadoEm: ctx.agora(),
  };
  await emTransacao(ctx, async (ctx) => {
    const [r] = await ctx.db
      .update(contaPagar)
      .set(campos)
      .where(and(eq(contaPagar.id, atual.id), eq(contaPagar.status, atual.status)));
    if (r.affectedRows === 0) return; // paga ou ajustada por outra requisição
    await registrarAuditoria(ctx.db, acc.chave, {
      acao: "editar",
      entidade: "conta_pagar",
      entidadeId: atual.id,
      familiaId: acc.fid,
      antes: contaPagarParaApi(acc.chave, atual),
      depois: contaPagarParaApi(acc.chave, { ...atual, ...campos }),
    });
  });
}
