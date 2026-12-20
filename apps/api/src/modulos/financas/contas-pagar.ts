import { and, asc, eq, gte, lt, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { compromisso, contaPagar } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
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
  hoje,
  idSchema,
  intervaloMes,
  mesSchema,
  somarMeses,
} from "./comum.js";
import { sincronizarFaturas } from "./faturas.js";
import { abastecer, compromissoParaApi, type LinhaCompromisso } from "./compromissos.js";
import { dataDoVencimento, inicioDoCiclo, numeroGeral } from "./compromissos-regras.js";
import { inserirLancamentos, lancamentoParaApi, validarLancamento } from "./lancamentos.js";
import { ESCOPOS, METODOS, RECORRENCIAS, STATUS_CONTA_PAGAR, type Metodo } from "./listas.js";
import {
  acessoFinancas,
  contaUsavel,
  donoDoRegistro,
  podeAlterar,
  registroVisivel,
  validarMembro,
  type AcessoFin,
} from "./visibilidade.js";

export type LinhaContaPagar = typeof contaPagar.$inferSelect;

/** Quantas ocorrências a recorrência gera de uma vez. */
const OCORRENCIAS = { nenhuma: 1, mensal: 12, anual: 2 } as const;
const PASSO_MESES = { nenhuma: 0, mensal: 1, anual: 12 } as const;

export function contaPagarParaApi(chave: Buffer, l: LinhaContaPagar, dataHoje?: string) {
  return {
    id: l.id,
    descricao: decifrar(chave, l.descricaoCifrado, em("conta_pagar", l.id)("descricao_cifrado")),
    favorecido: decifrarOpcional(
      chave,
      l.favorecidoCifrado,
      em("conta_pagar", l.id)("favorecido_cifrado"),
    ),
    categoriaId: l.categoriaId,
    valorCentavos: l.valorCifrado
      ? decifrarCentavos(chave, l.valorCifrado, em("conta_pagar", l.id)("valor_cifrado"))
      : null,
    vencimento: l.vencimento,
    status: l.status,
    recorrencia: l.recorrencia,
    grupoId: l.grupoId,
    parcelaNumero: l.parcelaNumero,
    parcelaTotal: l.parcelaTotal,
    contaId: l.contaId,
    metodo: l.metodo,
    membroId: l.membroId,
    pagoPorMembroId: l.pagoPorMembroId,
    escopo: l.escopo,
    lancamentoId: l.lancamentoId,
    lembreteDias: l.lembreteDias,
    compromissoId: l.compromissoId,
    cartaoId: l.cartaoId,
    faturaMes: l.faturaMes,
    atrasada: dataHoje !== undefined && l.status === "pendente" && l.vencimento < dataHoje,
  };
}

/** Contas a pagar ativas da família visíveis para a pessoa, com filtro opcional. */
export async function contasPagarVisiveis(ctx: Contexto, acc: AcessoFin, cond: SQL[] = []) {
  await abastecer(ctx, acc);
  await sincronizarFaturas(ctx, acc);
  const linhas = await ctx.db
    .select()
    .from(contaPagar)
    .where(and(eq(contaPagar.familiaId, acc.fid), naoExcluido(contaPagar), ...cond))
    .orderBy(asc(contaPagar.vencimento), asc(contaPagar.id));
  const visiveis: LinhaContaPagar[] = [];
  for (const l of linhas) if (await registroVisivel(acc, l)) visiveis.push(l);
  return visiveis;
}

async function contaPagarVisivel(ctx: Contexto, acc: AcessoFin, id: string) {
  const [l] = await ctx.db
    .select()
    .from(contaPagar)
    .where(and(eq(contaPagar.id, id), eq(contaPagar.familiaId, acc.fid), naoExcluido(contaPagar)));
  if (!l || !(await registroVisivel(acc, l))) throw erros.naoEncontrado();
  return l;
}

export const corpoPagar = z.object({
  valorCentavos: centavosPositivo.optional(),
  data: dataSchema.optional(),
  contaId: idSchema.nullable().optional(),
  metodo: z.enum(METODOS).nullable().optional(),
  pagoPorMembroId: idSchema.nullable().optional(),
});

/**
 * Paga a conta: cria o lançamento (`origem=conta_pagar`) e marca paga. Chame dentro de
 * `emTransacao`. A troca de status é condicional: dois pagamentos simultâneos não geram dois
 * lançamentos (o segundo recebe 409 e a transação dele é desfeita).
 */
export async function pagarConta(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  cp: LinhaContaPagar,
  p: z.infer<typeof corpoPagar>,
) {
  // Ver uma conta individual de outra pessoa ("A vê B") não dá direito de pagá-la.
  if (cp.escopo === "individual" && !podeAlterar(acc, cp.membroId)) throw erros.proibido();
  if (cp.status !== "pendente") throw erros.conflito("Esta conta não está pendente.");
  const atual = contaPagarParaApi(acc.chave, cp);
  const valor = p.valorCentavos ?? atual.valorCentavos;
  if (!valor) throw erros.dadosInvalidos("Informe o valor pago.");
  const contaId = p.contaId !== undefined ? p.contaId : atual.contaId;
  // Fatura de cartão: as compras já contaram como gasto; pagar é transferência conta → cartão.
  const fatura = cp.cartaoId !== null;
  if (fatura && !contaId)
    throw erros.dadosInvalidos("Escolha a conta de onde sai o pagamento da fatura.");
  const dados = {
    tipo: fatura ? ("transferencia" as const) : ("despesa" as const),
    valorCentavos: valor,
    data: p.data ?? hoje(ctx),
    descricao: atual.descricao,
    favorecido: atual.favorecido,
    categoriaId: fatura ? null : atual.categoriaId,
    contaId,
    contaDestinoId: fatura ? cp.cartaoId : null,
    escopo: atual.escopo,
    metodo: (p.metodo !== undefined ? p.metodo : atual.metodo) as Metodo | null,
    pagoPorMembroId:
      (p.pagoPorMembroId !== undefined ? p.pagoPorMembroId : atual.pagoPorMembroId) ?? acc.membroId,
    membroId: atual.membroId,
  };
  await validarLancamento(ctx, acc, dados);
  const lancamentoId = novoId();
  const valorCifrado = cifrarCentavos(acc.chave, valor, em("conta_pagar", cp.id)("valor_cifrado"));
  const [r] = await ctx.db
    .update(contaPagar)
    .set({
      status: "paga",
      lancamentoId,
      valorCifrado,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    })
    .where(and(eq(contaPagar.id, cp.id), eq(contaPagar.status, "pendente")));
  if (r.affectedRows === 0) throw erros.conflito("Esta conta não está pendente.");
  const [lanc] = await inserirLancamentos(ctx, acc, req, dados, {
    origem: "conta_pagar",
    contaPagarId: cp.id,
    id: lancamentoId,
  });
  const paga = { ...cp, status: "paga" as const, lancamentoId };
  paga.valorCifrado = valorCifrado;
  const depois = contaPagarParaApi(acc.chave, paga);
  await registrarAuditoria(ctx.db, acc.chave, {
    acao: "editar",
    entidade: "conta_pagar",
    entidadeId: cp.id,
    familiaId: acc.fid,
    usuarioId: acc.autor,
    antes: atual,
    depois,
    ipHash: ipHash(ctx, req),
  });
  return { contaPagar: depois, lancamento: lancamentoParaApi(acc.chave, lanc!) };
}

const corpoNova = z.object({
  descricao: z.string().trim().min(1).max(200),
  favorecido: z.string().trim().max(200).nullable().optional(),
  categoriaId: idSchema.nullable().optional(),
  valorCentavos: centavosPositivo.nullable().optional(),
  vencimento: dataSchema,
  recorrencia: z.enum(RECORRENCIAS).default("nenhuma"),
  parcelas: z.number().int().min(1).max(MAX_PARCELAS).default(1),
  contaId: idSchema.nullable().optional(),
  metodo: z.enum(METODOS).nullable().optional(),
  pagoPorMembroId: idSchema.nullable().optional(),
  escopo: z.enum(ESCOPOS).default("familia"),
  membroId: idSchema.optional(),
  lembreteDias: z.number().int().min(0).max(30).default(2),
});

const corpoEdicao = corpoNova
  .omit({ recorrencia: true, parcelas: true, membroId: true })
  .partial()
  .extend({
    escopo: z.enum(ESCOPOS).optional(),
    lembreteDias: z.number().int().min(0).max(30).optional(),
  });

const filtros = z.object({
  mes: mesSchema.optional(),
  status: z.enum(STATUS_CONTA_PAGAR).optional(),
});

/** A fatura acompanha as compras do cartão: muda-se a compra, não a fatura. */
const faturaAutomatica = () =>
  erros.conflito("A fatura muda sozinha com as compras do cartão. Edite as compras.");

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

export function rotasContasPagar(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/contas-pagar";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const f = filtros.parse(req.query);
    const cond: SQL[] = [];
    if (f.mes) {
      const { inicio, fim } = intervaloMes(f.mes);
      cond.push(gte(contaPagar.vencimento, inicio), lt(contaPagar.vencimento, fim));
    }
    if (f.status) cond.push(eq(contaPagar.status, f.status));
    const dataHoje = hoje(ctx);
    return (await contasPagarVisiveis(ctx, acc, cond)).map((l) =>
      contaPagarParaApi(acc.chave, l, dataHoje),
    );
  });

  app.get<P>(`${base}/atrasadas`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const dataHoje = hoje(ctx);
    const linhas = await contasPagarVisiveis(ctx, acc, [
      eq(contaPagar.status, "pendente"),
      lt(contaPagar.vencimento, dataHoje),
    ]);
    return linhas.map((l) => contaPagarParaApi(acc.chave, l, dataHoje));
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const d = corpoNova.parse(req.body);
    if (d.parcelas > 1 && d.recorrencia !== "nenhuma")
      throw erros.dadosInvalidos("Escolha parcelas ou recorrência, não os dois.");
    const membroId = await donoDoRegistro(ctx, acc, d.membroId);
    if (d.categoriaId) await validarCategoria(ctx, acc.fid, d.categoriaId);
    if (d.contaId) await contaUsavel(ctx, acc, d.contaId);
    if (d.pagoPorMembroId) await validarMembro(ctx, acc.fid, d.pagoPorMembroId);

    const parcelado = d.parcelas > 1;
    const total = parcelado ? d.parcelas : OCORRENCIAS[d.recorrencia];
    const passo = parcelado ? 1 : PASSO_MESES[d.recorrencia];
    const grupoId = total > 1 ? novoId() : null;
    const agora = ctx.agora();
    const linhas: LinhaContaPagar[] = [];
    for (let i = 0; i < total; i++) {
      const id = novoId();
      const local = em("conta_pagar", id);
      linhas.push({
        id,
        familiaId: acc.fid,
        membroId,
        descricaoCifrado: cifrar(acc.chave, d.descricao, local("descricao_cifrado")),
        favorecidoCifrado: cifrarOpcional(acc.chave, d.favorecido, local("favorecido_cifrado")),
        categoriaId: d.categoriaId ?? null,
        valorCifrado: d.valorCentavos
          ? cifrarCentavos(acc.chave, d.valorCentavos, local("valor_cifrado"))
          : null,
        vencimento: somarMeses(d.vencimento, i * passo),
        status: "pendente",
        recorrencia: d.recorrencia,
        grupoId,
        parcelaNumero: parcelado ? i + 1 : null,
        parcelaTotal: parcelado ? total : null,
        contaId: d.contaId ?? null,
        metodo: d.metodo ?? null,
        pagoPorMembroId: d.pagoPorMembroId ?? null,
        escopo: d.escopo,
        lancamentoId: null,
        lembreteDias: d.lembreteDias,
        compromissoId: null,
        ciclo: null,
        cartaoId: null,
        faturaMes: null,
        criadoEm: agora,
        criadoPor: acc.autor,
        atualizadoEm: agora,
        atualizadoPor: acc.autor,
        excluidoEm: null,
        excluidoPor: null,
      });
    }
    await emTransacao(ctx, async (ctx) => {
      for (const l of linhas) {
        await ctx.db.insert(contaPagar).values(l);
        await registrarAuditoria(ctx.db, acc.chave, {
          acao: "incluir",
          entidade: "conta_pagar",
          entidadeId: l.id,
          familiaId: acc.fid,
          usuarioId: acc.autor,
          depois: contaPagarParaApi(acc.chave, l),
          ipHash: ipHash(ctx, req),
        });
      }
    });
    return reply.status(201).send(contaPagarParaApi(acc.chave, linhas[0]!, hoje(ctx)));
  });

  app.patch<PI & { Querystring: { aplicar?: string } }>(
    `${base}/:id`,
    { preHandler: guarda(ctx) },
    async (req) => {
      const acc = await acessoFinancas(ctx, req, req.params.fid, true);
      const { aplicar } = z
        .object({ aplicar: z.enum(["esta", "futuras"]).default("esta") })
        .parse(req.query);
      const m = corpoEdicao.parse(req.body);
      const atual = await contaPagarVisivel(ctx, acc, req.params.id);
      if (!podeAlterar(acc, atual.membroId)) throw erros.proibido();
      if (atual.cartaoId) throw faturaAutomatica();
      // Paga ou descartada: o que vale é o lançamento; editar aqui descolaria os dois.
      if (atual.status !== "pendente")
        throw erros.conflito("Esta conta já foi paga ou descartada. Edite o lançamento.");
      if (m.categoriaId) await validarCategoria(ctx, acc.fid, m.categoriaId);
      if (m.contaId) await contaUsavel(ctx, acc, m.contaId);
      if (m.pagoPorMembroId) await validarMembro(ctx, acc.fid, m.pagoPorMembroId);

      const novaData =
        m.vencimento !== undefined && m.vencimento !== atual.vencimento ? m.vencimento : null;
      let alvos = [atual];
      /** Datas novas de cada vencimento (só quando a data muda em "esta e as próximas"). */
      const datas = new Map<string, string>();
      let reancorar: { c: LinhaCompromisso; campos: Partial<LinhaCompromisso> } | null = null;
      const [comp] = atual.compromissoId
        ? await ctx.db
            .select()
            .from(compromisso)
            .where(
              and(
                eq(compromisso.id, atual.compromissoId),
                eq(compromisso.familiaId, acc.fid),
                naoExcluido(compromisso),
              ),
            )
        : [];
      if (comp && (aplicar === "futuras" || comp.tipo === "unico")) {
        // Vencimento de compromisso: "as próximas" são as de número maior, e a data nova vira a
        // âncora do compromisso (os vencimentos que ainda vão ser criados seguem o dia novo).
        const geral = (v: LinhaContaPagar) =>
          numeroGeral(comp.parcelas, v.ciclo ?? 1, v.parcelaNumero ?? 1);
        const g0 = geral(atual);
        if (aplicar === "futuras") {
          const pendentes = await ctx.db
            .select()
            .from(contaPagar)
            .where(
              and(
                eq(contaPagar.compromissoId, comp.id),
                eq(contaPagar.familiaId, acc.fid),
                eq(contaPagar.status, "pendente"),
                naoExcluido(contaPagar),
              ),
            );
          alvos = [
            atual,
            ...pendentes.filter(
              (v) => v.id !== atual.id && geral(v) > g0 && podeAlterar(acc, v.membroId),
            ),
          ];
        }
        if (novaData) {
          for (const v of alvos)
            datas.set(v.id, dataDoVencimento(novaData, comp.periodicidade, geral(v), g0));
          const ancora = { inicio: novaData, ancoraNumero: g0 };
          reancorar = {
            c: comp,
            campos: { ...ancora, inicioCiclo: inicioDoCiclo({ ...comp, ...ancora }, comp.ciclo) },
          };
        }
      } else if (aplicar === "futuras" && atual.grupoId) {
        const grupo = await ctx.db
          .select()
          .from(contaPagar)
          .where(
            and(
              eq(contaPagar.grupoId, atual.grupoId),
              eq(contaPagar.familiaId, acc.fid),
              eq(contaPagar.status, "pendente"),
              gte(contaPagar.vencimento, atual.vencimento),
              naoExcluido(contaPagar),
            ),
          )
          .orderBy(asc(contaPagar.vencimento), asc(contaPagar.parcelaNumero));
        alvos = [atual, ...grupo.filter((g) => g.id !== atual.id && podeAlterar(acc, g.membroId))];
        if (novaData) {
          // Parcelas ou repetição avulsa: cada próxima fica um passo depois da anterior.
          const passo = (atual.parcelaTotal ?? 1) > 1 ? 1 : PASSO_MESES[atual.recorrencia] || 1;
          alvos.forEach((v, i) => datas.set(v.id, somarMeses(novaData, i * passo)));
        }
      }
      const agora = ctx.agora();
      const resultado: LinhaContaPagar[] = [];
      await emTransacao(ctx, async (ctx) => {
        if (reancorar) {
          const { c, campos } = reancorar;
          const depois = { ...c, ...campos, atualizadoEm: agora, atualizadoPor: acc.autor };
          await ctx.db
            .update(compromisso)
            .set({ ...campos, atualizadoEm: agora, atualizadoPor: acc.autor })
            .where(eq(compromisso.id, c.id));
          await registrarAuditoria(ctx.db, acc.chave, {
            acao: "editar",
            entidade: "compromisso",
            entidadeId: c.id,
            familiaId: acc.fid,
            usuarioId: acc.autor,
            antes: compromissoParaApi(acc.chave, c),
            depois: compromissoParaApi(acc.chave, depois),
            ipHash: ipHash(ctx, req),
          });
        }
        for (const alvo of alvos) {
          const local = em("conta_pagar", alvo.id);
          // A data digitada vale para esta; as próximas recebem a data calculada (ou ficam).
          const vencimento = datas.get(alvo.id) ?? (alvo.id === atual.id ? novaData : null);
          const campos = {
            ...(m.descricao !== undefined && {
              descricaoCifrado: cifrar(acc.chave, m.descricao, local("descricao_cifrado")),
            }),
            ...(m.favorecido !== undefined && {
              favorecidoCifrado: cifrarOpcional(
                acc.chave,
                m.favorecido,
                local("favorecido_cifrado"),
              ),
            }),
            ...(m.categoriaId !== undefined && { categoriaId: m.categoriaId }),
            ...(m.valorCentavos !== undefined && {
              valorCifrado: m.valorCentavos
                ? cifrarCentavos(acc.chave, m.valorCentavos, local("valor_cifrado"))
                : null,
            }),
            ...(vencimento ? { vencimento } : {}),
            ...(m.contaId !== undefined && { contaId: m.contaId }),
            ...(m.metodo !== undefined && { metodo: m.metodo }),
            ...(m.pagoPorMembroId !== undefined && { pagoPorMembroId: m.pagoPorMembroId }),
            ...(m.escopo !== undefined && { escopo: m.escopo }),
            ...(m.lembreteDias !== undefined && { lembreteDias: m.lembreteDias }),
            atualizadoEm: agora,
            atualizadoPor: acc.autor,
          };
          const nova = { ...alvo, ...campos };
          const [r] = await ctx.db
            .update(contaPagar)
            .set(campos)
            .where(and(eq(contaPagar.id, alvo.id), eq(contaPagar.status, "pendente")));
          if (r.affectedRows === 0) throw erros.conflito("Esta conta mudou. Atualize a tela.");
          await registrarAuditoria(ctx.db, acc.chave, {
            acao: "editar",
            entidade: "conta_pagar",
            entidadeId: alvo.id,
            familiaId: acc.fid,
            usuarioId: acc.autor,
            antes: contaPagarParaApi(acc.chave, alvo),
            depois: contaPagarParaApi(acc.chave, nova),
            ipHash: ipHash(ctx, req),
          });
          resultado.push(nova);
        }
      });
      return contaPagarParaApi(acc.chave, resultado[0]!, hoje(ctx));
    },
  );

  app.post<PI>(`${base}/:id/pagar`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const p = corpoPagar.parse(req.body ?? {});
    const cp = await contaPagarVisivel(ctx, acc, req.params.id);
    return emTransacao(ctx, (ctx) => pagarConta(ctx, acc, req, cp, p));
  });

  app.post<PI>(`${base}/:id/descartar`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const cp = await contaPagarVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, cp.membroId)) throw erros.proibido();
    if (cp.cartaoId) throw faturaAutomatica();
    const nova = { ...cp, status: "descartada" as const };
    await emTransacao(ctx, async (ctx) => {
      const [r] = await ctx.db
        .update(contaPagar)
        .set({ status: "descartada", atualizadoEm: ctx.agora(), atualizadoPor: acc.autor })
        .where(and(eq(contaPagar.id, cp.id), eq(contaPagar.status, "pendente")));
      if (r.affectedRows === 0) throw erros.conflito("Esta conta não está pendente.");
      await registrarAuditoria(ctx.db, acc.chave, {
        acao: "editar",
        entidade: "conta_pagar",
        entidadeId: cp.id,
        familiaId: acc.fid,
        usuarioId: acc.autor,
        antes: contaPagarParaApi(acc.chave, cp),
        depois: contaPagarParaApi(acc.chave, nova),
        ipHash: ipHash(ctx, req),
      });
    });
    return contaPagarParaApi(acc.chave, nova, hoje(ctx));
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid, true);
    const cp = await contaPagarVisivel(ctx, acc, req.params.id);
    if (!podeAlterar(acc, cp.membroId)) throw erros.proibido();
    if (cp.cartaoId) throw faturaAutomatica();
    await emTransacao(ctx, (ctx) =>
      excluirLogico(ctx.db, acc.chave, {
        tabela: "conta_pagar",
        id: cp.id,
        usuarioId: acc.autor,
        familiaId: acc.fid,
      }),
    );
    return reply.status(204).send();
  });
}
