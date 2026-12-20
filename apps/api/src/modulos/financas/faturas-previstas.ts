import { and, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { cartaoFaturaPrevista, conta } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { guarda } from "../auth/guarda.js";
import { centavosPositivo, cifrarCentavos, decifrarCentavos, em, mesSchema } from "./comum.js";
import { acessoFinancas, podeAlterar, visaoDaConta } from "./visibilidade.js";

export type FaturaPrevista = { mes: string; valorCentavos: number };

export const corpoFaturasPrevistas = z
  .array(z.object({ mes: mesSchema, valorCentavos: centavosPositivo }))
  .max(60);

/** Faturas previstas ativas de cada cartão, por mês (ordem crescente). */
export async function faturasPrevistas(
  ctx: Contexto,
  chave: Buffer,
  fid: string,
  cartaoIds: string[],
): Promise<Map<string, FaturaPrevista[]>> {
  const mapa = new Map<string, FaturaPrevista[]>();
  if (!cartaoIds.length) return mapa;
  const linhas = await ctx.db
    .select()
    .from(cartaoFaturaPrevista)
    .where(
      and(
        eq(cartaoFaturaPrevista.familiaId, fid),
        inArray(cartaoFaturaPrevista.contaId, cartaoIds),
        naoExcluido(cartaoFaturaPrevista),
      ),
    );
  for (const l of linhas.sort((a, b) => a.mes.localeCompare(b.mes))) {
    const lista = mapa.get(l.contaId) ?? [];
    lista.push({
      mes: l.mes,
      valorCentavos: decifrarCentavos(
        chave,
        l.valorCifrado,
        em("cartao_fatura_prevista", l.id)("valor_cifrado"),
      ),
    });
    mapa.set(l.contaId, lista);
  }
  return mapa;
}

/**
 * Substitui as faturas previstas do cartão pela lista (mês do vencimento → valor) e audita.
 * Mês fora da lista sai (exclusão lógica). Chame dentro de `emTransacao`.
 */
export async function gravarFaturasPrevistas(
  ctx: Contexto,
  quem: { chave: Buffer; fid: string; autor: string; ipHash?: string },
  cartaoId: string,
  pedidos: FaturaPrevista[],
): Promise<void> {
  const meses = new Set<string>();
  for (const p of pedidos) {
    if (meses.has(p.mes)) throw erros.dadosInvalidos("Mês repetido.");
    meses.add(p.mes);
  }
  const existentes = await ctx.db
    .select()
    .from(cartaoFaturaPrevista)
    .where(eq(cartaoFaturaPrevista.contaId, cartaoId));
  const antes = (await faturasPrevistas(ctx, quem.chave, quem.fid, [cartaoId])).get(cartaoId) ?? [];
  const agora = ctx.agora();
  for (const p of pedidos) {
    const e = existentes.find((x) => x.mes === p.mes);
    const id = e?.id ?? novoId();
    const valorCifrado = cifrarCentavos(
      quem.chave,
      p.valorCentavos,
      em("cartao_fatura_prevista", id)("valor_cifrado"),
    );
    if (e)
      await ctx.db
        .update(cartaoFaturaPrevista)
        .set({
          valorCifrado,
          excluidoEm: null,
          excluidoPor: null,
          atualizadoEm: agora,
          atualizadoPor: quem.autor,
        })
        .where(eq(cartaoFaturaPrevista.id, e.id));
    else
      await ctx.db.insert(cartaoFaturaPrevista).values({
        id,
        familiaId: quem.fid,
        contaId: cartaoId,
        mes: p.mes,
        valorCifrado,
        criadoPor: quem.autor,
        atualizadoPor: quem.autor,
      });
  }
  for (const e of existentes)
    if (!e.excluidoEm && !meses.has(e.mes))
      await ctx.db
        .update(cartaoFaturaPrevista)
        .set({
          excluidoEm: agora,
          excluidoPor: quem.autor,
          atualizadoEm: agora,
          atualizadoPor: quem.autor,
        })
        .where(eq(cartaoFaturaPrevista.id, e.id));
  await registrarAuditoria(ctx.db, quem.chave, {
    acao: "editar",
    entidade: "cartao_fatura_prevista",
    entidadeId: cartaoId,
    familiaId: quem.fid,
    usuarioId: quem.autor,
    antes,
    depois: [...pedidos].sort((a, b) => a.mes.localeCompare(b.mes)),
    ...(quem.ipHash ? { ipHash: quem.ipHash } : {}),
  });
}

type PI = { Params: { fid: string; id: string } };

export function rotasFaturasPrevistas(app: FastifyInstance, ctx: Contexto) {
  app.put<PI>(
    "/api/familias/:fid/contas/:id/faturas-previstas",
    { preHandler: guarda(ctx) },
    async (req) => {
      const acc = await acessoFinancas(ctx, req, req.params.fid, true);
      const pedidos = corpoFaturasPrevistas.parse(req.body);
      const [c] = await ctx.db
        .select()
        .from(conta)
        .where(and(eq(conta.id, req.params.id), eq(conta.familiaId, acc.fid), naoExcluido(conta)));
      if (!c) throw erros.naoEncontrado();
      const v = await visaoDaConta(acc, c, new Set());
      if (!v.visivel) throw erros.naoEncontrado();
      if (!podeAlterar(acc, c.donoMembroId)) throw erros.proibido();
      if (c.tipo !== "cartao_credito")
        throw erros.dadosInvalidos("Só cartão de crédito tem fatura.");
      await emTransacao(ctx, (ctx) =>
        gravarFaturasPrevistas(
          ctx,
          { chave: acc.chave, fid: acc.fid, autor: acc.autor, ipHash: ipHash(ctx, req) },
          c.id,
          pedidos,
        ),
      );
      return (await faturasPrevistas(ctx, acc.chave, acc.fid, [c.id])).get(c.id) ?? [];
    },
  );
}
