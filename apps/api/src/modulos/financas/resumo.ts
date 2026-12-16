import { and, eq, gte, lt } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Contexto } from "../../contexto.js";
import { contaPagar, lancamento } from "../../db/schema.js";
import { naoExcluido } from "../../exclusao.js";
import { guarda } from "../auth/guarda.js";
import { em, decifrarCentavos, hoje, intervaloMes, mesAtual, mesSchema } from "./comum.js";
import { contasVisiveis } from "./contas.js";
import { contasPagarVisiveis } from "./contas-pagar.js";
import { acessoFinancas, registroVisivel } from "./visibilidade.js";

type Mov = { tipo: string; valor: number; categoriaId: string | null; membroId: string };

function totais(movs: Mov[]) {
  let entradas = 0;
  let saidas = 0;
  const cats = new Map<string, { categoriaId: string | null; tipo: string; total: number }>();
  for (const m of movs) {
    if (m.tipo === "transferencia") continue; // transferência não é gasto nem receita
    if (m.tipo === "receita") entradas += m.valor;
    else saidas += m.valor;
    const k = `${m.tipo}|${m.categoriaId ?? ""}`;
    const c = cats.get(k) ?? { categoriaId: m.categoriaId, tipo: m.tipo, total: 0 };
    c.total += m.valor;
    cats.set(k, c);
  }
  return {
    entradasCentavos: entradas,
    saidasCentavos: saidas,
    porCategoria: [...cats.values()]
      .sort((a, b) => b.total - a.total)
      .map((c) => ({ categoriaId: c.categoriaId, tipo: c.tipo, totalCentavos: c.total })),
  };
}

function somar(chave: Buffer, linhas: { id: string; valorCifrado: Buffer | null }[]) {
  return linhas.reduce(
    (s, l) =>
      s +
      (l.valorCifrado
        ? decifrarCentavos(chave, l.valorCifrado, em("conta_pagar", l.id)("valor_cifrado"))
        : 0),
    0,
  );
}

export function rotasResumo(app: FastifyInstance, ctx: Contexto) {
  app.get<{ Params: { fid: string } }>(
    "/api/familias/:fid/resumo",
    { preHandler: guarda(ctx) },
    async (req) => {
      const acc = await acessoFinancas(ctx, req, req.params.fid);
      const { mes: pedido } = z.object({ mes: mesSchema.optional() }).parse(req.query);
      const mes = pedido ?? mesAtual(ctx);
      const { inicio, fim } = intervaloMes(mes);

      const linhas = await ctx.db
        .select()
        .from(lancamento)
        .where(
          and(
            eq(lancamento.familiaId, acc.fid),
            naoExcluido(lancamento),
            gte(lancamento.data, inicio),
            lt(lancamento.data, fim),
          ),
        );
      const familia: Mov[] = [];
      const individual: Mov[] = [];
      for (const l of linhas) {
        if (!(await registroVisivel(acc, l))) continue;
        const m = {
          tipo: l.tipo,
          valor: decifrarCentavos(
            acc.chave,
            l.valorCifrado,
            em("lancamento", l.id)("valor_cifrado"),
          ),
          categoriaId: l.categoriaId,
          membroId: l.membroId,
        };
        (l.escopo === "familia" ? familia : individual).push(m);
      }
      const porMembro = new Map<string, { entradas: number; saidas: number }>();
      for (const m of individual) {
        if (m.tipo === "transferencia") continue;
        const t = porMembro.get(m.membroId) ?? { entradas: 0, saidas: 0 };
        if (m.tipo === "receita") t.entradas += m.valor;
        else t.saidas += m.valor;
        porMembro.set(m.membroId, t);
      }

      const dataHoje = hoje(ctx);
      const aPagar = await contasPagarVisiveis(ctx, acc, [
        eq(contaPagar.status, "pendente"),
        gte(contaPagar.vencimento, inicio),
        lt(contaPagar.vencimento, fim),
      ]);
      const atrasadas = await contasPagarVisiveis(ctx, acc, [
        eq(contaPagar.status, "pendente"),
        lt(contaPagar.vencimento, dataHoje),
      ]);
      const contas = await contasVisiveis(ctx, acc, mes);

      return {
        mes,
        familia: totais(familia),
        individual: {
          ...totais(individual),
          porMembro: [...porMembro.entries()].map(([membroId, t]) => ({
            membroId,
            entradasCentavos: t.entradas,
            saidasCentavos: t.saidas,
          })),
        },
        aPagar: {
          quantidade: aPagar.length,
          totalCentavos: somar(acc.chave, aPagar),
          semValor: aPagar.filter((l) => !l.valorCifrado).length,
        },
        atrasadas: { quantidade: atrasadas.length, totalCentavos: somar(acc.chave, atrasadas) },
        faturas: contas
          .filter((c) => c.tipo === "cartao_credito" && !c.parcial)
          .map((c) => ({
            contaId: c.id,
            nome: c.nome,
            totalCentavos: c.usadoNoMesCentavos ?? 0,
            limiteCentavos: c.limiteCentavos,
            diaVencimento: c.diaVencimento,
          })),
        contas: contas
          .filter((c) => !c.parcial)
          .map((c) => ({
            id: c.id,
            nome: c.nome,
            tipo: c.tipo,
            saldoCentavos: c.saldoCentavos,
          })),
      };
    },
  );
}
