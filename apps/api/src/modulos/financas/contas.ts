import { and, asc, eq, isNotNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { cartaoRepasse, conta, contaPagar } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";
import {
  em,
  centavosComSinal,
  centavosLimite,
  dataSchema,
  cifrarCentavos,
  decifrarCentavos,
  idSchema,
  mesAtual,
  mesSchema,
} from "./comum.js";
import { BANCOS, TIPOS_CONTA } from "./listas.js";
import { contaPagarParaApi, contasPagarVisiveis } from "./contas-pagar.js";
import { faturasPrevistas } from "./faturas-previstas.js";
import { calcularSaldo, movimentosDasContas, usadoNoMes } from "./saldos.js";
import {
  acessoFinancas,
  donoDoRegistro,
  podeAlterar,
  repassesAtivos,
  validarMembro,
  visaoDaConta,
  type AcessoFin,
  type LinhaConta,
} from "./visibilidade.js";

/** Dados da conta sem cálculos (usado na auditoria e na lixeira). */
export function contaBasica(chave: Buffer, c: LinhaConta) {
  const cartao = c.tipo === "cartao_credito";
  return {
    id: c.id,
    nome: decifrar(chave, c.nomeCifrado, em("conta", c.id)("nome_cifrado")),
    tipo: c.tipo,
    banco: c.banco,
    conjunta: c.conjunta,
    donoMembroId: c.donoMembroId,
    saldoInicialCentavos: decifrarCentavos(
      chave,
      c.saldoInicialCifrado,
      em("conta", c.id)("saldo_inicial_cifrado"),
    ),
    limiteCentavos:
      cartao && c.limiteCifrado
        ? decifrarCentavos(chave, c.limiteCifrado, em("conta", c.id)("limite_cifrado"))
        : null,
    diaFechamento: cartao ? c.diaFechamento : null,
    diaVencimento: cartao ? c.diaVencimento : null,
    contaVinculadaId: cartao ? c.contaVinculadaId : null,
    faturaInicialCentavos:
      cartao && c.faturaInicialCifrado
        ? decifrarCentavos(
            chave,
            c.faturaInicialCifrado,
            em("conta", c.id)("fatura_inicial_cifrado"),
          )
        : null,
    faturaInicialVencimento: cartao ? c.faturaInicialVencimento : null,
  };
}

/**
 * Contas visíveis para a pessoa, com saldo, uso do mês (cartão) e repasses. Com `faturas`, o
 * cartão traz também o total de cada fatura (sincroniza antes: não chame dentro de transação).
 */
export async function contasVisiveis(
  ctx: Contexto,
  acc: AcessoFin,
  mes: string,
  opcoes: { faturas?: boolean } = {},
) {
  const linhas = await ctx.db
    .select()
    .from(conta)
    .where(and(eq(conta.familiaId, acc.fid), naoExcluido(conta)))
    .orderBy(asc(conta.criadoEm), asc(conta.id));
  const repasses = await repassesAtivos(ctx, acc.fid);
  const visiveis: { linha: LinhaConta; veTudo: boolean }[] = [];
  for (const l of linhas) {
    const doCartao = new Set(repasses.filter((r) => r.contaId === l.id).map((r) => r.membroId));
    const v = await visaoDaConta(acc, l, doCartao);
    if (v.visivel) visiveis.push({ linha: l, veTudo: v.veTudo });
  }
  const movs = await movimentosDasContas(
    ctx,
    acc.chave,
    acc.fid,
    visiveis.map((v) => v.linha.id),
  );
  const idsVisiveis = new Set(visiveis.map((v) => v.linha.id));
  const previstas = await faturasPrevistas(
    ctx,
    acc.chave,
    acc.fid,
    visiveis.filter((v) => v.veTudo && v.linha.tipo === "cartao_credito").map((v) => v.linha.id),
  );
  const faturas = new Map<string, { mes: string; valorCentavos: number; status: string }[]>();
  if (opcoes.faturas)
    for (const l of await contasPagarVisiveis(ctx, acc, [isNotNull(contaPagar.cartaoId)])) {
      if (l.status === "descartada" || !l.cartaoId || !l.faturaMes) continue;
      const f = contaPagarParaApi(acc.chave, l);
      const lista = faturas.get(l.cartaoId) ?? [];
      lista.push({ mes: l.faturaMes, valorCentavos: f.valorCentavos ?? 0, status: l.status });
      faturas.set(l.cartaoId, lista);
    }
  return visiveis.map(({ linha, veTudo }) => {
    const basica = contaBasica(acc.chave, linha);
    // Vínculo só aparece se a conta ainda existe e a pessoa a vê.
    const b = {
      ...basica,
      contaVinculadaId:
        basica.contaVinculadaId && idsVisiveis.has(basica.contaVinculadaId)
          ? basica.contaVinculadaId
          : null,
    };
    const cartao = linha.tipo === "cartao_credito";
    const meus = repasses
      .filter((r) => r.contaId === linha.id && (veTudo || r.membroId === acc.membroId))
      .map((r) => ({
        membroId: r.membroId,
        limiteCentavos: decifrarCentavos(
          acc.chave,
          r.limiteCifrado,
          em("cartao_repasse", r.id)("limite_cifrado"),
        ),
        usadoNoMesCentavos: usadoNoMes(linha.id, mes, movs, r.membroId),
      }));
    if (!veTudo) {
      // Só usa o cartão por repasse: vê o próprio limite e o próprio uso, nunca os números do dono.
      const meu = meus[0];
      return {
        ...b,
        saldoInicialCentavos: null,
        limiteCentavos: meu?.limiteCentavos ?? null,
        saldoCentavos: null,
        usadoNoMesCentavos: meu?.usadoNoMesCentavos ?? 0,
        repasses: meus,
        faturasPrevistas: [],
        faturas: [],
        parcial: true,
      };
    }
    return {
      ...b,
      saldoCentavos: calcularSaldo(linha.id, b.saldoInicialCentavos, movs),
      usadoNoMesCentavos: cartao ? usadoNoMes(linha.id, mes, movs) : null,
      repasses: cartao ? meus : [],
      faturasPrevistas: cartao ? (previstas.get(linha.id) ?? []) : [],
      faturas: cartao ? (faturas.get(linha.id) ?? []) : [],
      parcial: false,
    };
  });
}

const dia = z.number().int().min(1).max(31);

const corpoNova = z.object({
  nome: z.string().trim().min(1).max(60),
  tipo: z.enum(TIPOS_CONTA),
  banco: z.enum(BANCOS),
  conjunta: z.boolean().default(false),
  donoMembroId: idSchema.optional(),
  saldoInicialCentavos: centavosComSinal.default(0),
  limiteCentavos: centavosLimite.nullable().optional(),
  diaFechamento: dia.nullable().optional(),
  diaVencimento: dia.nullable().optional(),
  contaVinculadaId: idSchema.nullable().optional(),
  faturaInicialCentavos: centavosLimite.nullable().optional(),
  faturaInicialVencimento: dataSchema.nullable().optional(),
});

const corpoEdicao = z
  .object({
    nome: z.string().trim().min(1).max(60),
    banco: z.enum(BANCOS),
    conjunta: z.boolean(),
    donoMembroId: idSchema,
    saldoInicialCentavos: centavosComSinal,
    limiteCentavos: centavosLimite.nullable(),
    diaFechamento: dia.nullable(),
    diaVencimento: dia.nullable(),
    contaVinculadaId: idSchema.nullable(),
    faturaInicialCentavos: centavosLimite.nullable(),
    faturaInicialVencimento: dataSchema.nullable(),
  })
  .partial();

/** Fatura inicial: valor e vencimento juntos (sem valor, sem data). */
function faturaInicial(
  chave: Buffer,
  id: string,
  valor: number | null | undefined,
  vencimento: string | null | undefined,
) {
  if (!valor) return { faturaInicialCifrado: null, faturaInicialVencimento: null };
  if (!vencimento) throw erros.dadosInvalidos("Informe quando vence a fatura em aberto.");
  return {
    faturaInicialCifrado: cifrarCentavos(chave, valor, em("conta", id)("fatura_inicial_cifrado")),
    faturaInicialVencimento: vencimento,
  };
}

const corpoRepasses = z
  .array(z.object({ membroId: idSchema, limiteCentavos: centavosLimite }))
  .max(20);

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

async function contaDaFamilia(ctx: Contexto, fid: string, id: string) {
  const [c] = await ctx.db
    .select()
    .from(conta)
    .where(and(eq(conta.id, id), eq(conta.familiaId, fid), naoExcluido(conta)));
  if (!c) throw erros.naoEncontrado();
  return c;
}

/**
 * Valida a conta onde o cartão fica: da mesma família, visível para a pessoa e que não seja
 * cartão. Inválida → 400 (sem dizer se existe).
 */
async function validarVinculo(ctx: Contexto, acc: AcessoFin, cartaoId: string, id: string) {
  const invalido = () => erros.dadosInvalidos("Escolha uma conta válida para o cartão.");
  if (id === cartaoId) throw invalido();
  const [c] = await ctx.db
    .select()
    .from(conta)
    .where(and(eq(conta.id, id), eq(conta.familiaId, acc.fid), naoExcluido(conta)));
  if (!c || c.tipo === "cartao_credito") throw invalido();
  const v = await visaoDaConta(acc, c, new Set());
  if (!v.visivel || !v.veTudo) throw invalido();
}

/** Conta que a pessoa pode alterar: visível e (dono, admin ou dev). Invisível → 404. */
async function contaAlteravel(ctx: Contexto, acc: AcessoFin, id: string) {
  const c = await contaDaFamilia(ctx, acc.fid, id);
  const repasses = await ctx.db
    .select({ membroId: cartaoRepasse.membroId })
    .from(cartaoRepasse)
    .where(and(eq(cartaoRepasse.contaId, id), naoExcluido(cartaoRepasse)));
  const v = await visaoDaConta(acc, c, new Set(repasses.map((r) => r.membroId)));
  if (!v.visivel) throw erros.naoEncontrado();
  if (!podeAlterar(acc, c.donoMembroId)) throw erros.proibido();
  return c;
}

export function rotasContas(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/contas";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { mes } = z.object({ mes: mesSchema.optional() }).parse(req.query);
    return contasVisiveis(ctx, acc, mes ?? mesAtual(ctx), { faturas: true });
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const d = corpoNova.parse(req.body);
    if (d.conjunta && !acc.eAdmin && !acc.viaDev) throw erros.proibido();
    const dono = await donoDoRegistro(ctx, acc, d.donoMembroId);
    const cartao = d.tipo === "cartao_credito";
    const id = novoId();
    if (d.contaVinculadaId) {
      if (!cartao) throw erros.dadosInvalidos("Só cartão de crédito fica dentro de uma conta.");
      await validarVinculo(ctx, acc, id, d.contaVinculadaId);
    }
    const local = em("conta", id);
    const linha = {
      id,
      familiaId: acc.fid,
      donoMembroId: dono,
      conjunta: d.conjunta,
      tipo: d.tipo,
      banco: d.banco,
      nomeCifrado: cifrar(acc.chave, d.nome, local("nome_cifrado")),
      saldoInicialCifrado: cifrarCentavos(
        acc.chave,
        d.saldoInicialCentavos,
        local("saldo_inicial_cifrado"),
      ),
      limiteCifrado:
        cartao && d.limiteCentavos != null
          ? cifrarCentavos(acc.chave, d.limiteCentavos, local("limite_cifrado"))
          : null,
      diaFechamento: cartao ? (d.diaFechamento ?? null) : null,
      diaVencimento: cartao ? (d.diaVencimento ?? null) : null,
      contaVinculadaId: cartao ? (d.contaVinculadaId ?? null) : null,
      ...(cartao
        ? faturaInicial(acc.chave, id, d.faturaInicialCentavos, d.faturaInicialVencimento)
        : { faturaInicialCifrado: null, faturaInicialVencimento: null }),
      criadoPor: acc.autor,
      atualizadoPor: acc.autor,
    };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(conta).values(linha);
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "incluir",
        entidade: "conta",
        entidadeId: linha.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        depois: contaBasica(acc.chave, linha as LinhaConta),
        ipHash: ipHash(ctx, req),
      });
    });
    const [criada] = (await contasVisiveis(ctx, acc, mesAtual(ctx))).filter(
      (c) => c.id === linha.id,
    );
    return reply.status(201).send(criada);
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const d = corpoEdicao.parse(req.body);
    const atual = await contaAlteravel(ctx, acc, req.params.id);
    if (d.conjunta !== undefined && d.conjunta !== atual.conjunta && !acc.eAdmin && !acc.viaDev)
      throw erros.proibido();
    if (d.donoMembroId && d.donoMembroId !== atual.donoMembroId) {
      if (!acc.eAdmin && !acc.viaDev) throw erros.proibido();
      await validarMembro(ctx, acc.fid, d.donoMembroId);
    }
    const antes = contaBasica(acc.chave, atual);
    const cartao = atual.tipo === "cartao_credito";
    if (d.contaVinculadaId) {
      if (!cartao) throw erros.dadosInvalidos("Só cartão de crédito fica dentro de uma conta.");
      if (d.contaVinculadaId !== atual.contaVinculadaId)
        await validarVinculo(ctx, acc, atual.id, d.contaVinculadaId);
    }
    const depois = { ...antes, ...d };
    const inicial = cartao
      ? faturaInicial(
          acc.chave,
          atual.id,
          depois.faturaInicialCentavos,
          depois.faturaInicialVencimento,
        )
      : { faturaInicialCifrado: null, faturaInicialVencimento: null };
    if (!inicial.faturaInicialCifrado) {
      depois.faturaInicialCentavos = null;
      depois.faturaInicialVencimento = null;
    }
    await emTransacao(ctx, async (ctx) => {
      await ctx.db
        .update(conta)
        .set({
          nomeCifrado: cifrar(acc.chave, depois.nome, em("conta", atual.id)("nome_cifrado")),
          banco: depois.banco,
          conjunta: depois.conjunta,
          donoMembroId: depois.donoMembroId,
          saldoInicialCifrado: cifrarCentavos(
            acc.chave,
            depois.saldoInicialCentavos,
            em("conta", atual.id)("saldo_inicial_cifrado"),
          ),
          limiteCifrado:
            cartao && depois.limiteCentavos != null
              ? cifrarCentavos(
                  acc.chave,
                  depois.limiteCentavos,
                  em("conta", atual.id)("limite_cifrado"),
                )
              : null,
          diaFechamento: cartao ? depois.diaFechamento : null,
          diaVencimento: cartao ? depois.diaVencimento : null,
          contaVinculadaId: cartao ? depois.contaVinculadaId : null,
          ...inicial,
          atualizadoEm: ctx.agora(),
          atualizadoPor: acc.autor,
        })
        .where(eq(conta.id, atual.id));
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "conta",
        entidadeId: atual.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes,
        depois,
        ipHash: ipHash(ctx, req),
      });
    });
    const [editada] = (await contasVisiveis(ctx, acc, mesAtual(ctx))).filter(
      (c) => c.id === atual.id,
    );
    if (!editada) throw erros.naoEncontrado();
    return editada;
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const atual = await contaAlteravel(ctx, acc, req.params.id);
    await emTransacao(ctx, (ctx) =>
      excluirLogico(ctx.db, acc.chave, {
        tabela: "conta",
        id: atual.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      }),
    );
    return reply.status(204).send();
  });

  app.put<PI>(`${base}/:id/repasses`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const pedidos = corpoRepasses.parse(req.body);
    const c = await contaAlteravel(ctx, acc, req.params.id);
    if (c.tipo !== "cartao_credito")
      throw erros.dadosInvalidos("Só cartão de crédito tem repasse.");
    const ids = new Set<string>();
    for (const p of pedidos) {
      if (ids.has(p.membroId)) throw erros.dadosInvalidos("Membro repetido.");
      if (p.membroId === c.donoMembroId)
        throw erros.dadosInvalidos("O dono do cartão não precisa de repasse.");
      await validarMembro(ctx, acc.fid, p.membroId);
      ids.add(p.membroId);
    }
    const existentes = await ctx.db
      .select()
      .from(cartaoRepasse)
      .where(eq(cartaoRepasse.contaId, c.id));
    const antes = existentes
      .filter((e) => !e.excluidoEm)
      .map((e) => ({
        membroId: e.membroId,
        limiteCentavos: decifrarCentavos(
          acc.chave,
          e.limiteCifrado,
          em("cartao_repasse", e.id)("limite_cifrado"),
        ),
      }));
    await emTransacao(ctx, async (ctx) => {
      const agora = ctx.agora();
      for (const p of pedidos) {
        const e = existentes.find((x) => x.membroId === p.membroId);
        const repasseId = e?.id ?? novoId();
        const limiteCifrado = cifrarCentavos(
          acc.chave,
          p.limiteCentavos,
          em("cartao_repasse", repasseId)("limite_cifrado"),
        );
        if (e) {
          await ctx.db
            .update(cartaoRepasse)
            .set({
              limiteCifrado,
              excluidoEm: null,
              excluidoPor: null,
              atualizadoEm: agora,
              atualizadoPor: acc.autor,
            })
            .where(eq(cartaoRepasse.id, e.id));
        } else {
          await ctx.db.insert(cartaoRepasse).values({
            id: repasseId,
            familiaId: acc.fid,
            contaId: c.id,
            membroId: p.membroId,
            limiteCifrado,
            criadoPor: acc.autor,
            atualizadoPor: acc.autor,
          });
        }
      }
      for (const e of existentes) {
        if (!e.excluidoEm && !ids.has(e.membroId)) {
          await ctx.db
            .update(cartaoRepasse)
            .set({
              excluidoEm: agora,
              excluidoPor: acc.autor,
              atualizadoEm: agora,
              atualizadoPor: acc.autor,
            })
            .where(eq(cartaoRepasse.id, e.id));
        }
      }
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "cartao_repasse",
        entidadeId: c.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes,
        depois: pedidos,
        ipHash: ipHash(ctx, req),
      });
    });
    return pedidos;
  });
}
