import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { conta, contaPagar, sugestao } from "../../db/schema.js";
import { ErroApi, erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar, hmac } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";
import {
  em,
  centavosPositivo,
  cifrarCentavos,
  dataNoFuso,
  dataSchema,
  decifrarCentavos,
  diasEntre,
  idSchema,
} from "./comum.js";
import { contaPagarParaApi, contasPagarVisiveis, pagarConta } from "./contas-pagar.js";
import {
  camposLancamento,
  dadosDoCorpo,
  inserirLancamentos,
  lancamentoParaApi,
  validarLancamento,
} from "./lancamentos.js";
import { BANCOS, METODOS, STATUS_SUGESTAO, TIPOS_CATEGORIA } from "./listas.js";
import {
  acessoFinancas,
  contaUsavel,
  repassesAtivos,
  type AcessoFin,
  type LinhaConta,
} from "./visibilidade.js";

type LinhaSugestao = typeof sugestao.$inferSelect;

/** Janela da deduplicação: a mesma notificação repetida dentro de 10 min vira uma sugestão só. */
const JANELA_MS = 10 * 60_000;

export function sugestaoParaApi(chave: Buffer, s: LinhaSugestao) {
  return {
    id: s.id,
    banco: s.banco,
    tipo: s.tipo,
    valorCentavos: decifrarCentavos(chave, s.valorCifrado, em("sugestao", s.id)("valor_cifrado")),
    estabelecimento: decifrar(
      chave,
      s.estabelecimentoCifrado,
      em("sugestao", s.id)("estabelecimento_cifrado"),
    ),
    dataHora: s.dataHora,
    contaId: s.contaId,
    status: s.status,
    membroId: s.membroId,
    lancamentoId: s.lancamentoId,
    contaPagarId: s.contaPagarId,
    criadoEm: s.criadoEm,
  };
}

/**
 * Sugestão visível: quem recebeu; se a conta for conjunta ou cartão repassado, todos que usam
 * a conta (dono + membros com repasse; conjunta = todos). Dev vê todas.
 */
async function sugestaoVisivel(
  acc: AcessoFin,
  s: Pick<LinhaSugestao, "membroId" | "contaId">,
  contas: Map<string, LinhaConta>,
  repassados: Map<string, Set<string>>,
): Promise<boolean> {
  if (acc.viaDev || s.membroId === acc.membroId) return true;
  if (!s.contaId || !acc.membroId) return false;
  const c = contas.get(s.contaId);
  if (!c) return false;
  if (c.conjunta) return true;
  const rep = repassados.get(c.id);
  if (c.tipo === "cartao_credito" && rep && rep.size > 0)
    return c.donoMembroId === acc.membroId || rep.has(acc.membroId);
  return false;
}

async function mapasDeContas(ctx: Contexto, fid: string) {
  // Conta excluída não abre a sugestão para mais ninguém.
  const contas = await ctx.db
    .select()
    .from(conta)
    .where(and(eq(conta.familiaId, fid), naoExcluido(conta)));
  const repassados = new Map<string, Set<string>>();
  for (const r of await repassesAtivos(ctx, fid)) {
    if (!repassados.has(r.contaId)) repassados.set(r.contaId, new Set());
    repassados.get(r.contaId)!.add(r.membroId);
  }
  return { contas: new Map(contas.map((c) => [c.id, c])), repassados };
}

/** Conta a pagar pendente que provavelmente é este pagamento: valor ±1% e vencimento ±5 dias. */
function provavel(
  chave: Buffer,
  s: { tipo: string; valorCentavos: number; dataHora: Date },
  pendentes: (typeof contaPagar.$inferSelect)[],
) {
  if (s.tipo !== "despesa") return null;
  const dia = dataNoFuso(s.dataHora);
  for (const p of pendentes) {
    if (!p.valorCifrado) continue;
    const v = decifrarCentavos(chave, p.valorCifrado, em("conta_pagar", p.id)("valor_cifrado"));
    if (Math.abs(v - s.valorCentavos) > v * 0.01) continue;
    if (Math.abs(diasEntre(dia, p.vencimento)) > 5) continue;
    const api = contaPagarParaApi(chave, p);
    return {
      id: api.id,
      descricao: api.descricao,
      valorCentavos: api.valorCentavos,
      vencimento: api.vencimento,
    };
  }
  return null;
}

const corpoNova = z.object({
  banco: z.enum(BANCOS),
  tipo: z.enum(TIPOS_CATEGORIA),
  valorCentavos: centavosPositivo,
  estabelecimento: z.string().trim().min(1).max(200),
  dataHora: z.iso.datetime({ offset: true }),
  contaId: idSchema.nullable().optional(),
});

const corpoConfirmarConta = z.object({
  contaPagarId: idSchema,
  data: dataSchema.optional(),
  contaId: idSchema.nullable().optional(),
  metodo: z.enum(METODOS).nullable().optional(),
});

const corpoConfirmarLancamento = camposLancamento.partial();

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

export function rotasSugestoes(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/sugestoes";

  async function listarVisiveis(acc: AcessoFin, status: LinhaSugestao["status"]) {
    const linhas = await ctx.db
      .select()
      .from(sugestao)
      .where(
        and(eq(sugestao.familiaId, acc.fid), eq(sugestao.status, status), naoExcluido(sugestao)),
      )
      .orderBy(desc(sugestao.dataHora), desc(sugestao.id));
    const { contas, repassados } = await mapasDeContas(ctx, acc.fid);
    const out: LinhaSugestao[] = [];
    for (const s of linhas) if (await sugestaoVisivel(acc, s, contas, repassados)) out.push(s);
    return out;
  }

  async function sugestaoDaPessoa(acc: AcessoFin, id: string) {
    const [s] = await ctx.db
      .select()
      .from(sugestao)
      .where(and(eq(sugestao.id, id), eq(sugestao.familiaId, acc.fid), naoExcluido(sugestao)));
    if (!s) throw erros.naoEncontrado();
    const { contas, repassados } = await mapasDeContas(ctx, acc.fid);
    if (!(await sugestaoVisivel(acc, s, contas, repassados))) throw erros.naoEncontrado();
    return s;
  }

  async function comProvavel(acc: AcessoFin, linhas: LinhaSugestao[]) {
    const pendentes = await contasPagarVisiveis(ctx, acc, [eq(contaPagar.status, "pendente")]);
    return linhas.map((s) => {
      const api = sugestaoParaApi(acc.chave, s);
      return {
        ...api,
        contaPagarProvavel: s.status === "pendente" ? provavel(acc.chave, api, pendentes) : null,
      };
    });
  }

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { status } = z
      .object({ status: z.enum(STATUS_SUGESTAO).default("pendente") })
      .parse(req.query);
    return comProvavel(acc, await listarVisiveis(acc, status));
  });

  app.get<P>(`${base}/contagem`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    return { pendentes: (await listarVisiveis(acc, "pendente")).length };
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    if (!acc.membroId)
      throw new ErroApi(403, "proibido", "Só membros da família enviam notificações.");
    const d = corpoNova.parse(req.body);
    if (d.contaId) await contaUsavel(ctx, acc, d.contaId);
    const dataHora = new Date(d.dataHora);
    const janela = Math.floor(dataHora.getTime() / JANELA_MS);
    const chaveDedup = hmac(
      ctx.config.hmacs.sugestao,
      // Com conta informada (ex.: conjunta), os celulares de todos que a usam geram uma sugestão só.
      // Sem conta, a chave é da pessoa: compras iguais de duas pessoas não se fundem.
      `sugestao|${acc.fid}|${d.banco}|${d.valorCentavos}|${janela}|${d.contaId ?? `membro:${acc.membroId}`}`,
    );
    const existente = async () => {
      const [s] = await ctx.db
        .select()
        .from(sugestao)
        .where(and(eq(sugestao.familiaId, acc.fid), eq(sugestao.chaveDedup, chaveDedup)));
      return s;
    };
    const ja = await existente();
    if (ja) return reply.status(200).send((await comProvavel(acc, [ja]))[0]);

    const id = novoId();
    const linha: LinhaSugestao = {
      id,
      familiaId: acc.fid,
      membroId: acc.membroId,
      banco: d.banco,
      tipo: d.tipo,
      valorCifrado: cifrarCentavos(acc.chave, d.valorCentavos, em("sugestao", id)("valor_cifrado")),
      estabelecimentoCifrado: cifrar(
        acc.chave,
        d.estabelecimento,
        em("sugestao", id)("estabelecimento_cifrado"),
      ),
      dataHora,
      contaId: d.contaId ?? null,
      status: "pendente",
      lancamentoId: null,
      contaPagarId: null,
      chaveDedup,
      criadoEm: ctx.agora(),
      criadoPor: acc.autor,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
      excluidoEm: null,
      excluidoPor: null,
    };
    try {
      await emTransacao(ctx, async (ctx) => {
        await ctx.db.insert(sugestao).values(linha);
        await registrarAuditoria(ctx.db, acc.chave, {
          acao: "incluir",
          entidade: "sugestao",
          entidadeId: linha.id,
          familiaId: acc.fid,
          usuarioId: acc.autor,
          depois: sugestaoParaApi(acc.chave, linha),
          ipHash: ipHash(ctx, req),
        });
      });
    } catch (e) {
      // Dois celulares enviando a mesma notificação ao mesmo tempo: o segundo devolve a primeira.
      const outra = await existente();
      if (outra) return reply.status(200).send((await comProvavel(acc, [outra]))[0]);
      throw e;
    }
    return reply.status(201).send((await comProvavel(acc, [linha]))[0]);
  });

  app.post<PI>(`${base}/:id/confirmar`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const s = await sugestaoDaPessoa(acc, req.params.id);
    if (s.status !== "pendente") throw erros.conflito("Esta sugestão já foi resolvida.");
    const api = sugestaoParaApi(acc.chave, s);
    const corpo = (req.body ?? {}) as Record<string, unknown>;

    const marcar = async (ctx: Contexto, lancamentoId: string, contaPagarId: string | null) => {
      const [r] = await ctx.db
        .update(sugestao)
        .set({
          status: "confirmada",
          lancamentoId,
          contaPagarId,
          atualizadoEm: ctx.agora(),
          atualizadoPor: acc.autor,
        })
        .where(and(eq(sugestao.id, s.id), eq(sugestao.status, "pendente")));
      if (r.affectedRows === 0) throw erros.conflito("Esta sugestão já foi resolvida.");
      const depois = { ...api, status: "confirmada" as const, lancamentoId, contaPagarId };
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "sugestao",
        entidadeId: s.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: api,
        depois,
        ipHash: ipHash(ctx, req),
      });
      return depois;
    };

    if (typeof corpo.contaPagarId === "string") {
      const c = corpoConfirmarConta.parse(corpo);
      const [cp] = await ctx.db
        .select()
        .from(contaPagar)
        .where(
          and(
            eq(contaPagar.id, c.contaPagarId),
            eq(contaPagar.familiaId, acc.fid),
            naoExcluido(contaPagar),
          ),
        );
      if (!cp) throw erros.dadosInvalidos("Conta a pagar inválida.");
      const visiveis = await contasPagarVisiveis(ctx, acc, [eq(contaPagar.id, cp.id)]);
      if (visiveis.length === 0) throw erros.dadosInvalidos("Conta a pagar inválida.");
      return emTransacao(ctx, async (ctx) => {
        const pago = await pagarConta(ctx, acc, req, cp, {
          valorCentavos: api.valorCentavos,
          data: c.data ?? dataNoFuso(api.dataHora),
          contaId: c.contaId !== undefined ? c.contaId : (api.contaId ?? cp.contaId),
          metodo: c.metodo,
        });
        const sug = await marcar(ctx, pago.lancamento.id, cp.id);
        return { sugestao: sug, lancamento: pago.lancamento, contaPagar: pago.contaPagar };
      });
    }

    const c = corpoConfirmarLancamento.parse(corpo);
    const base = camposLancamento.parse({
      tipo: api.tipo,
      valorCentavos: api.valorCentavos,
      data: dataNoFuso(api.dataHora),
      favorecido: api.estabelecimento,
      contaId: api.contaId,
      ...c,
    });
    // Dono do lançamento: quem recebeu a notificação, salvo escolha explícita (admin/dev).
    const d = await dadosDoCorpo(ctx, acc, {
      ...base,
      membroId: c.membroId ?? acc.membroId ?? s.membroId,
    });
    if (!c.membroId) d.membroId = s.membroId;
    await validarLancamento(ctx, acc, d);
    return emTransacao(ctx, async (ctx) => {
      const [lanc] = await inserirLancamentos(ctx, acc, req, d, { origem: "notificacao" });
      const sug = await marcar(ctx, lanc!.id, null);
      return { sugestao: sug, lancamento: lancamentoParaApi(acc.chave, lanc!), contaPagar: null };
    });
  });

  app.post<PI>(`${base}/:id/descartar`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const s = await sugestaoDaPessoa(acc, req.params.id);
    const api = sugestaoParaApi(acc.chave, s);
    const depois = { ...api, status: "descartada" as const };
    await emTransacao(ctx, async (ctx) => {
      const [r] = await ctx.db
        .update(sugestao)
        .set({ status: "descartada", atualizadoEm: ctx.agora(), atualizadoPor: acc.autor })
        .where(and(eq(sugestao.id, s.id), eq(sugestao.status, "pendente")));
      if (r.affectedRows === 0) throw erros.conflito("Esta sugestão já foi resolvida.");
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "sugestao",
        entidadeId: s.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: api,
        depois,
        ipHash: ipHash(ctx, req),
      });
    });
    return depois;
  });
}
