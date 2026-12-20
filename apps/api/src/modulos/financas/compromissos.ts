import { and, asc, eq, gte, inArray, isNotNull, isNull, max, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { compromisso, compromissoValor, contaPagar, membro } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { criarAviso } from "../avisos/rotas.js";
import { guarda } from "../auth/guarda.js";
import { validarCategoria } from "./categorias.js";
import {
  MAX_PARCELAS,
  centavosPositivo,
  cifrarCentavos,
  cifrarOpcional,
  dataSchema,
  decifrarCentavos,
  decifrarOpcional,
  em,
  hoje,
  idSchema,
} from "./comum.js";
import { contaPagarParaApi, type LinhaContaPagar } from "./contas-pagar.js";
import { dataDoVencimento, planejar } from "./compromissos-regras.js";
import { AO_TERMINAR, ESCOPOS, METODOS, PERIODICIDADES, TIPOS_COMPROMISSO } from "./listas.js";
import {
  acessoFinancas,
  contaUsavel,
  donoDoRegistro,
  podeAlterar,
  registroVisivel,
  validarMembro,
  type AcessoFin,
} from "./visibilidade.js";

export type LinhaCompromisso = typeof compromisso.$inferSelect;

const local = (id: string) => em("compromisso", id);

function valorDe(chave: Buffer, c: LinhaCompromisso): number | null {
  return c.valorCifrado
    ? decifrarCentavos(chave, c.valorCifrado, local(c.id)("valor_cifrado"))
    : null;
}

export function compromissoParaApi(chave: Buffer, c: LinhaCompromisso) {
  const fimCiclo =
    c.tipo !== "unico" && c.parcelas !== null
      ? dataDoVencimento(c.inicio, c.periodicidade, c.ciclo * c.parcelas, c.ancoraNumero)
      : null;
  return {
    id: c.id,
    descricao: decifrar(chave, c.descricaoCifrado, local(c.id)("descricao_cifrado")),
    favorecido: decifrarOpcional(chave, c.favorecidoCifrado, local(c.id)("favorecido_cifrado")),
    categoriaId: c.categoriaId,
    valorCentavos: valorDe(chave, c),
    tipo: c.tipo,
    periodicidade: c.periodicidade,
    parcelas: c.parcelas,
    aoTerminar: c.aoTerminar,
    ciclo: c.ciclo,
    inicioCiclo: c.inicioCiclo,
    /** Último vencimento do ciclo atual (nulo = sem prazo). */
    fimCiclo,
    precisaValor: c.precisaValor,
    status: c.status,
    contaId: c.contaId,
    metodo: c.metodo,
    membroId: c.membroId,
    pagoPorMembroId: c.pagoPorMembroId,
    escopo: c.escopo,
    lembreteDias: c.lembreteDias,
  };
}

/** Monta o vencimento `numero` do `ciclo` de um compromisso. */
function novoVencimento(
  acc: AcessoFin,
  c: LinhaCompromisso,
  dados: { descricao: string; favorecido: string | null },
  ciclo: number,
  numero: number,
  vencimento: string,
  valor: number | null,
  agora: Date,
): LinhaContaPagar {
  const id = novoId();
  const l = em("conta_pagar", id);
  return {
    id,
    familiaId: c.familiaId,
    membroId: c.membroId,
    descricaoCifrado: cifrar(acc.chave, dados.descricao, l("descricao_cifrado")),
    favorecidoCifrado: cifrarOpcional(acc.chave, dados.favorecido, l("favorecido_cifrado")),
    categoriaId: c.categoriaId,
    valorCifrado: valor ? cifrarCentavos(acc.chave, valor, l("valor_cifrado")) : null,
    vencimento,
    status: "pendente",
    recorrencia: c.tipo === "recorrente" ? c.periodicidade : "nenhuma",
    grupoId: c.id,
    parcelaNumero: numero,
    parcelaTotal: c.tipo === "unico" ? null : c.parcelas,
    contaId: c.contaId,
    metodo: c.metodo,
    pagoPorMembroId: c.pagoPorMembroId,
    escopo: c.escopo,
    lancamentoId: null,
    lembreteDias: c.lembreteDias,
    compromissoId: c.id,
    ciclo,
    cartaoId: null,
    faturaMes: null,
    criadoEm: agora,
    criadoPor: null,
    atualizadoEm: agora,
    atualizadoPor: null,
    excluidoEm: null,
    excluidoPor: null,
  };
}

/**
 * Gera o que falta: vencimentos dos compromissos ativos e renovações de ciclo que chegaram na
 * hora. Idempotente e seguro com leituras simultâneas: índice único por
 * (compromisso, ciclo, número) e renovação condicional ao ciclo atual.
 */
export async function abastecer(ctx: Contexto, acc: AcessoFin, so?: string): Promise<void> {
  // Uma vez por requisição (a tela "A pagar" e o resumo fazem várias leituras).
  if (!so) {
    if (jaAbastecidos.has(acc)) return;
    jaAbastecidos.add(acc);
  }
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await abastecerAgora(ctx, acc, so);
    } catch (e) {
      // Leituras simultâneas podem colidir (deadlock): tenta de novo; se insistir, a leitura
      // segue sem os vencimentos novos (a próxima completa).
      if (tentativa >= 3) {
        console.error("abastecer compromissos falhou:", (e as Error).message);
        return;
      }
    }
  }
}

const jaAbastecidos = new WeakSet<AcessoFin>();

async function abastecerAgora(ctx: Contexto, acc: AcessoFin, so?: string): Promise<void> {
  const ativos = await ctx.db
    .select()
    .from(compromisso)
    .where(
      and(
        eq(compromisso.familiaId, acc.fid),
        eq(compromisso.status, "ativo"),
        naoExcluido(compromisso),
        ...(so ? [eq(compromisso.id, so)] : []),
      ),
    );
  if (!ativos.length) return;
  // Vencimentos excluídos também contam: excluir um vencimento não faz ele voltar.
  const ids = ativos.map((a) => a.id);
  const feitos = await ctx.db
    .select({
      cid: contaPagar.compromissoId,
      ciclo: contaPagar.ciclo,
      n: max(contaPagar.parcelaNumero),
    })
    .from(contaPagar)
    .where(and(eq(contaPagar.familiaId, acc.fid), inArray(contaPagar.compromissoId, ids)))
    .groupBy(contaPagar.compromissoId, contaPagar.ciclo);
  const dataHoje = hoje(ctx);

  for (const c of ativos) {
    const existentes = new Map<number, number>();
    for (const f of feitos)
      if (f.cid === c.id && f.ciclo !== null) existentes.set(f.ciclo, f.n ?? 0);
    const plano = planejar(c, dataHoje, existentes);
    if (!plano.gerar.length && !plano.renovacoes) continue;

    await emTransacao(ctx, async (ctx) => {
      if (plano.renovacoes) {
        const reajuste = c.aoTerminar === "reajustar";
        const campos = {
          ciclo: plano.ciclo,
          inicioCiclo: plano.inicioCiclo,
          ...(reajuste && { precisaValor: true, valorCifrado: null }),
          atualizadoEm: ctx.agora(),
        };
        const [r] = await ctx.db
          .update(compromisso)
          .set(campos)
          .where(and(eq(compromisso.id, c.id), eq(compromisso.ciclo, c.ciclo)));
        if (r.affectedRows === 0) return; // outra leitura renovou primeiro
        await registrarAuditoria(ctx.db, acc.chave, {
          acao: "editar",
          entidade: "compromisso",
          entidadeId: c.id,
          familiaId: acc.fid,
          antes: compromissoParaApi(acc.chave, c),
          depois: compromissoParaApi(acc.chave, { ...c, ...campos }),
        });
        if (reajuste) {
          const [dono] = await ctx.db
            .select({ usuarioId: membro.usuarioId })
            .from(membro)
            .where(eq(membro.id, c.membroId));
          if (dono) {
            const nome = compromissoParaApi(acc.chave, c).descricao;
            await criarAviso(ctx, {
              usuarioId: dono.usuarioId,
              familiaId: acc.fid,
              tipo: "compromisso_reajuste",
              texto: `${nome} renova em ${plano.inicioCiclo.split("-").reverse().join("/")}. Informe o valor novo.`,
            });
          }
        }
      }
      const dados = compromissoParaApi(acc.chave, c);
      for (const g of plano.gerar) {
        // Ciclos novos de um reajuste nascem com valor a definir.
        const valor =
          g.ciclo > c.ciclo && c.aoTerminar === "reajustar" ? null : dados.valorCentavos;
        const v = novoVencimento(
          acc,
          c,
          dados,
          g.ciclo,
          g.numero,
          g.vencimento,
          valor,
          ctx.agora(),
        );
        // IGNORE: o índice único barra o repetido e devolve 0 linhas (sem auditoria fantasma).
        const [r] = await ctx.db.insert(contaPagar).ignore().values(v);
        if (r.affectedRows !== 1) continue; // já existia
        await registrarAuditoria(ctx.db, acc.chave, {
          acao: "incluir",
          entidade: "conta_pagar",
          entidadeId: v.id,
          familiaId: acc.fid,
          depois: contaPagarParaApi(acc.chave, v),
        });
      }
    });
  }
}

const corpoNovo = z
  .object({
    descricao: z.string().trim().min(1).max(200),
    favorecido: z.string().trim().max(200).nullable().optional(),
    categoriaId: idSchema.nullable().optional(),
    valorCentavos: centavosPositivo.nullable().optional(),
    tipo: z.enum(TIPOS_COMPROMISSO),
    /** Data do primeiro vencimento. */
    inicio: dataSchema,
    periodicidade: z.enum(PERIODICIDADES).default("mensal"),
    parcelas: z.number().int().min(1).max(MAX_PARCELAS).nullable().optional(),
    aoTerminar: z.enum(AO_TERMINAR).default("encerrar"),
    contaId: idSchema.nullable().optional(),
    metodo: z.enum(METODOS).nullable().optional(),
    pagoPorMembroId: idSchema.nullable().optional(),
    escopo: z.enum(ESCOPOS).default("familia"),
    membroId: idSchema.optional(),
    lembreteDias: z.number().int().min(0).max(30).default(2),
  })
  .superRefine((d, c) => {
    if (d.tipo === "parcelado" && (!d.parcelas || d.parcelas < 2))
      c.addIssue({
        code: "custom",
        message: "Parcelado precisa de 2 parcelas ou mais.",
        path: ["parcelas"],
      });
  });

const corpoEdicao = z.object({
  descricao: z.string().trim().min(1).max(200).optional(),
  favorecido: z.string().trim().max(200).nullable().optional(),
  categoriaId: idSchema.nullable().optional(),
  valorCentavos: centavosPositivo.nullable().optional(),
  aoTerminar: z.enum(AO_TERMINAR).optional(),
  contaId: idSchema.nullable().optional(),
  metodo: z.enum(METODOS).nullable().optional(),
  pagoPorMembroId: idSchema.nullable().optional(),
  escopo: z.enum(ESCOPOS).optional(),
  lembreteDias: z.number().int().min(0).max(30).optional(),
});

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

async function compromissoVisivel(ctx: Contexto, acc: AcessoFin, id: string) {
  const [c] = await ctx.db
    .select()
    .from(compromisso)
    .where(
      and(eq(compromisso.id, id), eq(compromisso.familiaId, acc.fid), naoExcluido(compromisso)),
    );
  if (!c || !(await registroVisivel(acc, c))) throw erros.naoEncontrado();
  return c;
}

async function registrarValor(
  ctx: Contexto,
  acc: AcessoFin,
  c: { id: string; ciclo: number },
  desde: string,
  valor: number,
) {
  const id = novoId();
  const agora = ctx.agora();
  await ctx.db.insert(compromissoValor).values({
    id,
    familiaId: acc.fid,
    compromissoId: c.id,
    ciclo: c.ciclo,
    desde,
    valorCifrado: cifrarCentavos(acc.chave, valor, em("compromisso_valor", id)("valor_cifrado")),
    criadoEm: agora,
    criadoPor: acc.autor,
    atualizadoEm: agora,
    atualizadoPor: acc.autor,
    excluidoEm: null,
    excluidoPor: null,
  });
}

/** Vencimentos pendentes do compromisso a partir de uma data (inclusive). */
async function pendentesDesde(ctx: Contexto, acc: AcessoFin, cid: string, desde: string) {
  return ctx.db
    .select()
    .from(contaPagar)
    .where(
      and(
        eq(contaPagar.compromissoId, cid),
        eq(contaPagar.familiaId, acc.fid),
        eq(contaPagar.status, "pendente"),
        gte(contaPagar.vencimento, desde),
        naoExcluido(contaPagar),
      ),
    );
}

/** Aplica campos a vencimentos pendentes (com auditoria de cada um). */
async function propagar(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  alvos: LinhaContaPagar[],
  m: z.infer<typeof corpoEdicao>,
  extra: { status?: "descartada" } = {},
) {
  for (const alvo of alvos) {
    const l = em("conta_pagar", alvo.id);
    const campos = {
      ...(m.descricao !== undefined && {
        descricaoCifrado: cifrar(acc.chave, m.descricao, l("descricao_cifrado")),
      }),
      ...(m.favorecido !== undefined && {
        favorecidoCifrado: cifrarOpcional(acc.chave, m.favorecido, l("favorecido_cifrado")),
      }),
      ...(m.categoriaId !== undefined && { categoriaId: m.categoriaId }),
      ...(m.valorCentavos !== undefined && {
        valorCifrado: m.valorCentavos
          ? cifrarCentavos(acc.chave, m.valorCentavos, l("valor_cifrado"))
          : null,
      }),
      ...(m.contaId !== undefined && { contaId: m.contaId }),
      ...(m.metodo !== undefined && { metodo: m.metodo }),
      ...(m.pagoPorMembroId !== undefined && { pagoPorMembroId: m.pagoPorMembroId }),
      ...(m.escopo !== undefined && { escopo: m.escopo }),
      ...(m.lembreteDias !== undefined && { lembreteDias: m.lembreteDias }),
      ...extra,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const [r] = await ctx.db
      .update(contaPagar)
      .set(campos)
      .where(and(eq(contaPagar.id, alvo.id), eq(contaPagar.status, "pendente")));
    if (r.affectedRows === 0) continue; // foi paga no meio do caminho: o pagamento vale
    await registrarAuditoria(ctx.db, acc.chave, {
      acao: "editar",
      entidade: "conta_pagar",
      entidadeId: alvo.id,
      familiaId: acc.fid,
      usuarioId: acc.autor,
      antes: contaPagarParaApi(acc.chave, alvo),
      depois: contaPagarParaApi(acc.chave, { ...alvo, ...campos }),
      ipHash: ipHash(ctx, req),
    });
  }
}

export function rotasCompromissos(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/compromissos";

  app.get<P & { Querystring: { status?: string } }>(
    base,
    { preHandler: guarda(ctx) },
    async (req) => {
      const acc = await acessoFinancas(ctx, req, req.params.fid);
      await abastecer(ctx, acc);
      const linhas = await ctx.db
        .select()
        .from(compromisso)
        .where(and(eq(compromisso.familiaId, acc.fid), naoExcluido(compromisso)))
        .orderBy(asc(compromisso.criadoEm), asc(compromisso.id));
      const dataHoje = hoje(ctx);
      const proximos = await ctx.db
        .select({ cid: contaPagar.compromissoId, venc: sql<string>`min(${contaPagar.vencimento})` })
        .from(contaPagar)
        .where(
          and(
            eq(contaPagar.familiaId, acc.fid),
            eq(contaPagar.status, "pendente"),
            gte(contaPagar.vencimento, dataHoje),
            isNotNull(contaPagar.compromissoId),
            isNull(contaPagar.excluidoEm),
          ),
        )
        .groupBy(contaPagar.compromissoId);
      const prox = new Map(proximos.map((p) => [p.cid, String(p.venc).slice(0, 10)]));
      const out = [];
      for (const c of linhas)
        if (await registroVisivel(acc, c))
          out.push({
            ...compromissoParaApi(acc.chave, c),
            proximoVencimento: prox.get(c.id) ?? null,
          });
      return out;
    },
  );

  app.get<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    await abastecer(ctx, acc, req.params.id);
    const c = await compromissoVisivel(ctx, acc, req.params.id);
    const hist = await ctx.db
      .select()
      .from(compromissoValor)
      .where(and(eq(compromissoValor.compromissoId, c.id), naoExcluido(compromissoValor)))
      .orderBy(asc(compromissoValor.criadoEm), asc(compromissoValor.id));
    const vencs = await ctx.db
      .select()
      .from(contaPagar)
      .where(and(eq(contaPagar.compromissoId, c.id), naoExcluido(contaPagar)))
      .orderBy(asc(contaPagar.vencimento));
    const dataHoje = hoje(ctx);
    const visiveis: LinhaContaPagar[] = [];
    for (const v of vencs) if (await registroVisivel(acc, v)) visiveis.push(v);
    return {
      ...compromissoParaApi(acc.chave, c),
      historico: hist.map((h) => ({
        ciclo: h.ciclo,
        desde: h.desde,
        valorCentavos: decifrarCentavos(
          acc.chave,
          h.valorCifrado,
          em("compromisso_valor", h.id)("valor_cifrado"),
        ),
      })),
      vencimentos: visiveis.map((v) => contaPagarParaApi(acc.chave, v, dataHoje)),
    };
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const d = corpoNovo.parse(req.body);
    const membroId = await donoDoRegistro(ctx, acc, d.membroId);
    if (d.categoriaId) await validarCategoria(ctx, acc.fid, d.categoriaId);
    if (d.contaId) await contaUsavel(ctx, acc, d.contaId);
    if (d.pagoPorMembroId) await validarMembro(ctx, acc.fid, d.pagoPorMembroId);
    const id = novoId();
    const agora = ctx.agora();
    const l = local(id);
    const linha: LinhaCompromisso = {
      id,
      familiaId: acc.fid,
      membroId,
      descricaoCifrado: cifrar(acc.chave, d.descricao, l("descricao_cifrado")),
      favorecidoCifrado: cifrarOpcional(acc.chave, d.favorecido, l("favorecido_cifrado")),
      categoriaId: d.categoriaId ?? null,
      valorCifrado: d.valorCentavos
        ? cifrarCentavos(acc.chave, d.valorCentavos, l("valor_cifrado"))
        : null,
      tipo: d.tipo,
      periodicidade: d.tipo === "parcelado" ? "mensal" : d.periodicidade,
      parcelas: d.tipo === "unico" ? 1 : (d.parcelas ?? null),
      aoTerminar: d.tipo === "recorrente" && d.parcelas ? d.aoTerminar : "encerrar",
      ciclo: 1,
      inicio: d.inicio,
      ancoraNumero: 1,
      gerarDesde: hoje(ctx),
      inicioCiclo: d.inicio,
      precisaValor: false,
      status: "ativo",
      contaId: d.contaId ?? null,
      metodo: d.metodo ?? null,
      pagoPorMembroId: d.pagoPorMembroId ?? null,
      escopo: d.escopo,
      lembreteDias: d.lembreteDias,
      criadoEm: agora,
      criadoPor: acc.autor,
      atualizadoEm: agora,
      atualizadoPor: acc.autor,
      excluidoEm: null,
      excluidoPor: null,
    };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(compromisso).values(linha);
      if (d.valorCentavos) await registrarValor(ctx, acc, linha, d.inicio, d.valorCentavos);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "incluir",
        entidade: "compromisso",
        entidadeId: id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        depois: compromissoParaApi(acc.chave, linha),
        ipHash: ipHash(ctx, req),
      });
    });
    await abastecer(ctx, acc, id);
    return reply.status(201).send(compromissoParaApi(acc.chave, linha));
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const pedido = corpoEdicao.parse(req.body);
    const c = await compromissoVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, c.membroId)) throw erros.proibido();
    // Só o que mudou: o app manda o formulário inteiro, e um campo repetido não pode
    // sobrescrever o ajuste feito em um vencimento só.
    const atualApi: Record<string, unknown> = compromissoParaApi(acc.chave, c);
    const m = Object.fromEntries(
      Object.entries(pedido).filter(([k, v]) => v !== undefined && v !== atualApi[k]),
    ) as z.infer<typeof corpoEdicao>;
    if (m.categoriaId) await validarCategoria(ctx, acc.fid, m.categoriaId);
    if (m.contaId) await contaUsavel(ctx, acc, m.contaId);
    if (m.pagoPorMembroId) await validarMembro(ctx, acc.fid, m.pagoPorMembroId);
    if (m.aoTerminar !== undefined && (c.tipo !== "recorrente" || c.parcelas === null))
      throw erros.dadosInvalidos("Só recorrente com prazo renova.");
    const l = local(c.id);
    const dataHoje = hoje(ctx);
    const mudouValor = m.valorCentavos !== undefined;
    const campos = {
      ...(m.descricao !== undefined && {
        descricaoCifrado: cifrar(acc.chave, m.descricao, l("descricao_cifrado")),
      }),
      ...(m.favorecido !== undefined && {
        favorecidoCifrado: cifrarOpcional(acc.chave, m.favorecido, l("favorecido_cifrado")),
      }),
      ...(m.categoriaId !== undefined && { categoriaId: m.categoriaId }),
      ...(m.valorCentavos !== undefined && {
        valorCifrado: m.valorCentavos
          ? cifrarCentavos(acc.chave, m.valorCentavos, l("valor_cifrado"))
          : null,
        ...(m.valorCentavos ? { precisaValor: false } : {}),
      }),
      ...(m.aoTerminar !== undefined && { aoTerminar: m.aoTerminar }),
      ...(m.contaId !== undefined && { contaId: m.contaId }),
      ...(m.metodo !== undefined && { metodo: m.metodo }),
      ...(m.pagoPorMembroId !== undefined && { pagoPorMembroId: m.pagoPorMembroId }),
      ...(m.escopo !== undefined && { escopo: m.escopo }),
      ...(m.lembreteDias !== undefined && { lembreteDias: m.lembreteDias }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...c, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(compromisso).set(campos).where(eq(compromisso.id, c.id));
      if (mudouValor && m.valorCentavos)
        await registrarValor(ctx, acc, c, dataHoje, m.valorCentavos);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "compromisso",
        entidadeId: c.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: compromissoParaApi(acc.chave, c),
        depois: compromissoParaApi(acc.chave, novo),
        ipHash: ipHash(ctx, req),
      });
      const { aoTerminar: _a, ...paraVencimentos } = m;
      void _a;
      await propagar(
        ctx,
        acc,
        req,
        await pendentesDesde(ctx, acc, c.id, dataHoje),
        paraVencimentos,
      );
    });
    return compromissoParaApi(acc.chave, novo);
  });

  /** Informa o valor novo (depois de um reajuste): preenche os vencimentos sem valor. */
  app.post<PI>(`${base}/:id/valor`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const { valorCentavos } = z.object({ valorCentavos: centavosPositivo }).parse(req.body);
    const c = await compromissoVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, c.membroId)) throw erros.proibido();
    if (!c.precisaValor) throw erros.conflito("Este compromisso não está esperando valor novo.");
    const novo = {
      ...c,
      valorCifrado: cifrarCentavos(acc.chave, valorCentavos, local(c.id)("valor_cifrado")),
      precisaValor: false,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db
        .update(compromisso)
        .set({
          valorCifrado: novo.valorCifrado,
          precisaValor: false,
          atualizadoEm: novo.atualizadoEm,
          atualizadoPor: acc.autor,
        })
        .where(eq(compromisso.id, c.id));
      // Só os períodos renovados depois do último valor conhecido (nunca o 1º período, que pode
      // ser "valor a definir" de propósito, como conta de luz).
      const [ultimo] = await ctx.db
        .select({ ciclo: max(compromissoValor.ciclo) })
        .from(compromissoValor)
        .where(eq(compromissoValor.compromissoId, c.id));
      const desdeCiclo = Math.max(2, (ultimo?.ciclo ?? 0) + 1);
      await registrarValor(ctx, acc, c, c.inicioCiclo, valorCentavos);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "compromisso",
        entidadeId: c.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: compromissoParaApi(acc.chave, c),
        depois: compromissoParaApi(acc.chave, novo),
        ipHash: ipHash(ctx, req),
      });
      const semValor = (await pendentesDesde(ctx, acc, c.id, "0000-01-01")).filter(
        (v) => v.valorCifrado === null && (v.ciclo ?? 0) >= desdeCiclo,
      );
      await propagar(ctx, acc, req, semValor, { valorCentavos });
    });
    return compromissoParaApi(acc.chave, novo);
  });

  /** Encerra: para de gerar e descarta os vencimentos pendentes de hoje em diante. */
  app.post<PI>(`${base}/:id/encerrar`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const c = await compromissoVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, c.membroId)) throw erros.proibido();
    if (c.status === "encerrado") throw erros.conflito("Este compromisso já está encerrado.");
    const novo = {
      ...c,
      status: "encerrado" as const,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db
        .update(compromisso)
        .set({ status: "encerrado", atualizadoEm: novo.atualizadoEm, atualizadoPor: acc.autor })
        .where(eq(compromisso.id, c.id));
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "compromisso",
        entidadeId: c.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: compromissoParaApi(acc.chave, c),
        depois: compromissoParaApi(acc.chave, novo),
        ipHash: ipHash(ctx, req),
      });
      await propagar(
        ctx,
        acc,
        req,
        await pendentesDesde(ctx, acc, c.id, hoje(ctx)),
        {},
        {
          status: "descartada",
        },
      );
    });
    return compromissoParaApi(acc.chave, novo);
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const c = await compromissoVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, c.membroId)) throw erros.proibido();
    await emTransacao(ctx, async (ctx) => {
      await excluirLogico(ctx.db, acc.chave, {
        tabela: "compromisso",
        id: c.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      });
      await propagar(
        ctx,
        acc,
        req,
        await pendentesDesde(ctx, acc, c.id, hoje(ctx)),
        {},
        {
          status: "descartada",
        },
      );
    });
    return reply.status(204).send();
  });
}
