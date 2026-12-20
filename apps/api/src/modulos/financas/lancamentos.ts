import { and, desc, eq, gte, lt, or, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { lancamento } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { guarda } from "../auth/guarda.js";
import { validarCategoria } from "./categorias.js";
import {
  em,
  MAX_PARCELAS,
  centavosPositivo,
  cifrarCentavos,
  cifrarOpcional,
  dataSchema,
  decifrarCentavos,
  decifrarOpcional,
  idSchema,
  intervaloMes,
  mesAtual,
  mesSchema,
  somarMeses,
} from "./comum.js";
import { verificarLimite } from "./limite.js";
import { ESCOPOS, METODOS, TIPOS_LANCAMENTO, type Escopo, type Metodo } from "./listas.js";
import {
  acessoFinancas,
  contaUsavel,
  contasQueVejo,
  donoDoRegistro,
  podeAlterar,
  registroVisivel,
  validarMembro,
  type AcessoFin,
} from "./visibilidade.js";

type LinhaLancamento = typeof lancamento.$inferSelect;
type Origem = LinhaLancamento["origem"];

export function lancamentoParaApi(chave: Buffer, l: LinhaLancamento) {
  const local = em("lancamento", l.id);
  return {
    id: l.id,
    tipo: l.tipo,
    valorCentavos: decifrarCentavos(chave, l.valorCifrado, local("valor_cifrado")),
    data: l.data,
    descricao: decifrarOpcional(chave, l.descricaoCifrado, local("descricao_cifrado")),
    favorecido: decifrarOpcional(chave, l.favorecidoCifrado, local("favorecido_cifrado")),
    categoriaId: l.categoriaId,
    contaId: l.contaId,
    contaDestinoId: l.contaDestinoId,
    escopo: l.escopo,
    metodo: l.metodo,
    membroId: l.membroId,
    pagoPorMembroId: l.pagoPorMembroId,
    origem: l.origem,
    parcelaNumero: l.parcelaNumero,
    parcelaTotal: l.parcelaTotal,
    grupoId: l.grupoId,
    contaPagarId: l.contaPagarId,
    criadoEm: l.criadoEm,
  };
}

/** Campos editáveis de um lançamento (corpo do POST e do PATCH). */
export const camposLancamento = z.object({
  tipo: z.enum(TIPOS_LANCAMENTO),
  valorCentavos: centavosPositivo,
  data: dataSchema,
  descricao: z.string().trim().max(200).nullable().optional(),
  favorecido: z.string().trim().max(200).nullable().optional(),
  categoriaId: idSchema.nullable().optional(),
  contaId: idSchema.nullable().optional(),
  contaDestinoId: idSchema.nullable().optional(),
  escopo: z.enum(ESCOPOS).default("familia"),
  metodo: z.enum(METODOS).nullable().optional(),
  pagoPorMembroId: idSchema.nullable().optional(),
  membroId: idSchema.optional(),
});

export type DadosLancamento = {
  tipo: LinhaLancamento["tipo"];
  valorCentavos: number;
  data: string;
  descricao: string | null;
  favorecido: string | null;
  categoriaId: string | null;
  contaId: string | null;
  contaDestinoId: string | null;
  escopo: Escopo;
  metodo: Metodo | null;
  pagoPorMembroId: string | null;
  membroId: string;
};

/** Regras que dependem do banco: categoria, contas usáveis, membros da família, transferência. */
export async function validarLancamento(
  ctx: Contexto,
  acc: AcessoFin,
  d: DadosLancamento,
): Promise<void> {
  if (d.tipo === "transferencia") {
    if (!d.contaId || !d.contaDestinoId)
      throw erros.dadosInvalidos("Transferência precisa de conta de origem e de destino.");
    if (d.contaId === d.contaDestinoId)
      throw erros.dadosInvalidos("Origem e destino precisam ser contas diferentes.");
  } else if (d.contaDestinoId) {
    throw erros.dadosInvalidos("Conta de destino só existe em transferência.");
  }
  if (d.categoriaId) await validarCategoria(ctx, acc.fid, d.categoriaId);
  if (d.contaId) await contaUsavel(ctx, acc, d.contaId);
  if (d.contaDestinoId) await contaUsavel(ctx, acc, d.contaDestinoId);
  if (d.pagoPorMembroId) await validarMembro(ctx, acc.fid, d.pagoPorMembroId);
}

/** Normaliza o corpo validado pelo Zod em dados completos, resolvendo o dono. */
export async function dadosDoCorpo(
  ctx: Contexto,
  acc: AcessoFin,
  c: z.infer<typeof camposLancamento>,
): Promise<DadosLancamento> {
  return {
    tipo: c.tipo,
    valorCentavos: c.valorCentavos,
    data: c.data,
    descricao: c.descricao || null,
    favorecido: c.favorecido || null,
    categoriaId: c.categoriaId ?? null,
    contaId: c.contaId ?? null,
    contaDestinoId: c.contaDestinoId ?? null,
    escopo: c.escopo,
    metodo: c.metodo ?? null,
    pagoPorMembroId: c.pagoPorMembroId ?? null,
    membroId: await donoDoRegistro(ctx, acc, c.membroId),
  };
}

/**
 * Valor de cada parcela. `total`: divide o valor e os centavos que sobram vão na 1ª
 * (R$ 100 em 3× = 33,34 + 33,33 + 33,33); senão o valor já é o de cada parcela.
 */
export function valoresDasParcelas(valor: number, parcelas: number, total: boolean): number[] {
  if (!total) return Array.from({ length: parcelas }, () => valor);
  const base = Math.floor(valor / parcelas);
  return Array.from({ length: parcelas }, (_, i) =>
    i === 0 ? valor - base * (parcelas - 1) : base,
  );
}

/**
 * Grava um lançamento (ou o grupo de parcelas, uma por mês a partir de `data`), audita cada
 * um e roda o alerta de limite. Chame dentro de `emTransacao`.
 * `primeiraParcela` > 1 (compra que já vinha sendo paga): só grava dessa parcela em diante,
 * a primeira delas em `data`. `valorTotal`: `valorCentavos` é o total da compra.
 */
export async function inserirLancamentos(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  d: DadosLancamento,
  opcoes: {
    origem: Origem;
    parcelas?: number;
    primeiraParcela?: number;
    valorTotal?: boolean;
    contaPagarId?: string;
    id?: string;
  },
): Promise<LinhaLancamento[]> {
  const total = opcoes.parcelas ?? 1;
  const primeira = opcoes.primeiraParcela ?? 1;
  const valores = valoresDasParcelas(d.valorCentavos, total, opcoes.valorTotal ?? false);
  const grupoId = total > 1 ? novoId() : null;
  const criados: LinhaLancamento[] = [];
  const agora = ctx.agora();
  for (let i = primeira - 1; i < total; i++) {
    const id = criados.length === 0 && opcoes.id ? opcoes.id : novoId();
    const local = em("lancamento", id);
    const linha: LinhaLancamento = {
      id,
      familiaId: acc.fid,
      membroId: d.membroId,
      tipo: d.tipo,
      valorCifrado: cifrarCentavos(acc.chave, valores[i]!, local("valor_cifrado")),
      data: somarMeses(d.data, i - (primeira - 1)),
      descricaoCifrado: cifrarOpcional(acc.chave, d.descricao, local("descricao_cifrado")),
      favorecidoCifrado: cifrarOpcional(acc.chave, d.favorecido, local("favorecido_cifrado")),
      categoriaId: d.categoriaId,
      contaId: d.contaId,
      contaDestinoId: d.contaDestinoId,
      escopo: d.escopo,
      metodo: d.metodo,
      pagoPorMembroId: d.pagoPorMembroId,
      origem: opcoes.origem,
      parcelaNumero: grupoId ? i + 1 : null,
      parcelaTotal: grupoId ? total : null,
      grupoId,
      contaPagarId: opcoes.contaPagarId ?? null,
      criadoEm: agora,
      criadoPor: acc.autor,
      atualizadoEm: agora,
      atualizadoPor: acc.autor,
      excluidoEm: null,
      excluidoPor: null,
    };
    await ctx.db.insert(lancamento).values(linha);
    await registrarAuditoria(ctx.db, acc.chave, {
      acao: "incluir",
      entidade: "lancamento",
      entidadeId: linha.id,
      familiaId: acc.fid,
      usuarioId: acc.autor,
      depois: lancamentoParaApi(acc.chave, linha),
      ipHash: ipHash(ctx, req),
    });
    await verificarLimite(ctx, acc.chave, linha, acc.autor);
    criados.push(linha);
  }
  return criados;
}

/** Lançamento ativo da família visível para a pessoa; senão 404. */
async function lancamentoVisivel(ctx: Contexto, acc: AcessoFin, id: string) {
  const [l] = await ctx.db
    .select()
    .from(lancamento)
    .where(and(eq(lancamento.id, id), eq(lancamento.familiaId, acc.fid), naoExcluido(lancamento)));
  if (!l || !(await registroVisivel(acc, l))) throw erros.naoEncontrado();
  return l;
}

const corpoNovo = camposLancamento.extend({
  parcelas: z.number().int().min(1).max(MAX_PARCELAS).default(1),
  /** `total`: `valorCentavos` é o valor da compra, dividido nas parcelas. */
  valorE: z.enum(["parcela", "total"]).default("parcela"),
  /** Compra antiga: a parcela que cai na data informada (as anteriores não são gravadas). */
  parcelaInicial: z.number().int().min(1).max(MAX_PARCELAS).default(1),
});

const corpoEdicao = camposLancamento
  .omit({ membroId: true })
  .partial()
  .extend({ escopo: z.enum(ESCOPOS).optional(), membroId: idSchema.optional() });

const filtros = z.object({
  mes: mesSchema.optional(),
  contaId: idSchema.optional(),
  categoriaId: idSchema.optional(),
  escopo: z.enum(ESCOPOS).optional(),
});

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

export function rotasLancamentos(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/lancamentos";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const f = filtros.parse(req.query);
    const { inicio, fim } = intervaloMes(f.mes ?? mesAtual(ctx));
    const cond: SQL[] = [
      eq(lancamento.familiaId, acc.fid),
      naoExcluido(lancamento),
      gte(lancamento.data, inicio),
      lt(lancamento.data, fim),
    ];
    // Lançamento da família numa conta que a pessoa não vê: mostra o gasto, mas não a conta.
    const minhas = await contasQueVejo(ctx, acc);
    if (f.contaId) {
      if (!minhas.has(f.contaId)) throw erros.dadosInvalidos("Conta inválida.");
      cond.push(or(eq(lancamento.contaId, f.contaId), eq(lancamento.contaDestinoId, f.contaId))!);
    }
    if (f.categoriaId) cond.push(eq(lancamento.categoriaId, f.categoriaId));
    if (f.escopo) cond.push(eq(lancamento.escopo, f.escopo));
    const linhas = await ctx.db
      .select()
      .from(lancamento)
      .where(and(...cond))
      .orderBy(desc(lancamento.data), desc(lancamento.criadoEm), desc(lancamento.id));
    const esconder = (id: string | null) => (id && minhas.has(id) ? id : null);
    const visiveis = [];
    for (const l of linhas)
      if (await registroVisivel(acc, l)) {
        const api = lancamentoParaApi(acc.chave, l);
        visiveis.push({
          ...api,
          contaId: esconder(api.contaId),
          contaDestinoId: esconder(api.contaDestinoId),
        });
      }
    return visiveis;
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const corpo = corpoNovo.parse(req.body);
    if (corpo.parcelas > 1 && corpo.tipo === "transferencia")
      throw erros.dadosInvalidos("Transferência não é parcelada.");
    if (corpo.parcelaInicial > corpo.parcelas)
      throw erros.dadosInvalidos("A parcela atual passa do número de parcelas.");
    if (corpo.valorE === "total" && corpo.valorCentavos < corpo.parcelas)
      throw erros.dadosInvalidos("Valor pequeno demais para essas parcelas.");
    const d = await dadosDoCorpo(ctx, acc, corpo);
    await validarLancamento(ctx, acc, d);
    const criados = await emTransacao(ctx, (ctx) =>
      inserirLancamentos(ctx, acc, req, d, {
        origem: "manual",
        parcelas: corpo.parcelas,
        primeiraParcela: corpo.parcelaInicial,
        valorTotal: corpo.valorE === "total",
      }),
    );
    return reply.status(201).send(lancamentoParaApi(acc.chave, criados[0]!));
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const mudancas = corpoEdicao.parse(req.body);
    const atual = await lancamentoVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, atual.membroId)) throw erros.proibido();
    const antes = lancamentoParaApi(acc.chave, atual);
    const d: DadosLancamento = {
      tipo: mudancas.tipo ?? antes.tipo,
      valorCentavos: mudancas.valorCentavos ?? antes.valorCentavos,
      data: mudancas.data ?? antes.data,
      descricao: mudancas.descricao !== undefined ? mudancas.descricao || null : antes.descricao,
      favorecido:
        mudancas.favorecido !== undefined ? mudancas.favorecido || null : antes.favorecido,
      categoriaId: mudancas.categoriaId !== undefined ? mudancas.categoriaId : antes.categoriaId,
      contaId: mudancas.contaId !== undefined ? mudancas.contaId : antes.contaId,
      contaDestinoId:
        mudancas.contaDestinoId !== undefined ? mudancas.contaDestinoId : antes.contaDestinoId,
      escopo: mudancas.escopo ?? antes.escopo,
      metodo: mudancas.metodo !== undefined ? mudancas.metodo : antes.metodo,
      pagoPorMembroId:
        mudancas.pagoPorMembroId !== undefined ? mudancas.pagoPorMembroId : antes.pagoPorMembroId,
      membroId: antes.membroId,
    };
    if (mudancas.membroId && mudancas.membroId !== antes.membroId) {
      if (!acc.eAdmin && !acc.viaDev) throw erros.proibido();
      await validarMembro(ctx, acc.fid, mudancas.membroId);
      d.membroId = mudancas.membroId;
    }
    if (d.tipo !== "transferencia") d.contaDestinoId = null;
    await validarLancamento(ctx, acc, d);
    const campos = {
      membroId: d.membroId,
      tipo: d.tipo,
      valorCifrado: cifrarCentavos(
        acc.chave,
        d.valorCentavos,
        em("lancamento", atual.id)("valor_cifrado"),
      ),
      data: d.data,
      descricaoCifrado: cifrarOpcional(
        acc.chave,
        d.descricao,
        em("lancamento", atual.id)("descricao_cifrado"),
      ),
      favorecidoCifrado: cifrarOpcional(
        acc.chave,
        d.favorecido,
        em("lancamento", atual.id)("favorecido_cifrado"),
      ),
      categoriaId: d.categoriaId,
      contaId: d.contaId,
      contaDestinoId: d.contaDestinoId,
      escopo: d.escopo,
      metodo: d.metodo,
      pagoPorMembroId: d.pagoPorMembroId,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const linha: LinhaLancamento = { ...atual, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(lancamento).set(campos).where(eq(lancamento.id, atual.id));
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "lancamento",
        entidadeId: atual.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes,
        depois: lancamentoParaApi(acc.chave, linha),
        ipHash: ipHash(ctx, req),
      });
    });
    return lancamentoParaApi(acc.chave, linha);
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const atual = await lancamentoVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, atual.membroId)) throw erros.proibido();
    await emTransacao(ctx, (ctx) =>
      excluirLogico(ctx.db, acc.chave, {
        tabela: "lancamento",
        id: atual.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      }),
    );
    return reply.status(204).send();
  });
}
