import { and, desc, eq, inArray, ne } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, type Contexto } from "../../contexto.js";
import { tarefa, tarefaItem } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico, naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar } from "../../seguranca/cifra.js";
import { dataNoFuso, dataSchema, em, hoje, idSchema } from "../financas/comum.js";
import { ESCOPOS } from "../financas/listas.js";
import { acessoFinancas, validarMembro, type AcessoFin } from "../financas/visibilidade.js";
import { guarda } from "../auth/guarda.js";
import {
  cifrarNotas,
  cifrarTitulo,
  colunasDaLista,
  horaSchema,
  itemParaApi,
  itensDe,
  listaUsavel,
  listasDaFamilia,
  notasDe,
  notasSchema,
  podeEditarTarefa,
  repeticaoSchema,
  tarefaDaRota,
  tarefaParaApi,
  tarefaVisivel,
  textoTarefa,
  tituloDe,
  type LinhaItem,
  type LinhaLista,
  type LinhaTarefa,
} from "./comum.js";
import { idsEtiquetasAtivas, resolverEtiquetas } from "./etiquetas.js";
import { PRIORIDADES, STATUS_TAREFA, TIPOS_TAREFA } from "./listas.js";
import {
  produtoPorNome,
  produtoUsavel,
  nomeProduto,
  quantidadeSchema,
  unidadeSchema,
} from "./mercado.js";
import { proximaData, relatorio, type TarefaRelatorio } from "./regras.js";

type P = { Params: { fid: string } };
type PI = { Params: { fid: string; id: string } };

const PESO_PRIORIDADE = { alta: 0, media: 1, baixa: 2, nenhuma: 3 } as const;
const MAX_ITENS = 300;

/**
 * Responsáveis pedidos: `responsaveis` ou o `responsavelId` dos apps antigos. Sem repetidos;
 * cada um precisa ser membro da família. `undefined` = não mudou.
 */
async function responsaveisPedidos(
  ctx: Contexto,
  fid: string,
  d: { responsaveis?: string[]; responsavelId?: string | null },
): Promise<string[] | undefined> {
  const ids =
    d.responsaveis ??
    (d.responsavelId !== undefined ? (d.responsavelId ? [d.responsavelId] : []) : undefined);
  if (!ids) return undefined;
  const unicos = [...new Set(ids)];
  for (const id of unicos) await validarMembro(ctx, fid, id);
  return unicos;
}

/** Item na criação: texto (checklist) ou, no mercado, produto/nome com quantidade e quem pega. */
const itemEntrada = z
  .object({
    texto: textoTarefa.optional(),
    produtoId: idSchema.optional(),
    quantidade: quantidadeSchema.nullable().optional(),
    unidade: unidadeSchema.nullable().optional(),
    responsavelId: idSchema.nullable().optional(),
  })
  .refine((i) => i.texto || i.produtoId, { message: "Informe o texto ou o produto." });
type ItemEntrada = z.infer<typeof itemEntrada>;

const listaResponsaveis = z.array(idSchema).max(10);

const corpoNovo = z.object({
  titulo: textoTarefa,
  tipo: z.enum(TIPOS_TAREFA).default("comum"),
  responsaveis: listaResponsaveis.optional(),
  notas: notasSchema.nullable().optional(),
  listaId: idSchema.nullable().optional(),
  colunaId: idSchema.nullable().optional(),
  responsavelId: idSchema.nullable().optional(),
  prazo: dataSchema.nullable().optional(),
  hora: horaSchema.nullable().optional(),
  prioridade: z.enum(PRIORIDADES).default("nenhuma"),
  etiquetas: z.array(idSchema).max(20).default([]),
  novasEtiquetas: z.array(z.string()).max(20).default([]),
  repeticao: repeticaoSchema.nullable().optional(),
  lembreteMinutos: z.number().int().min(0).max(10080).nullable().optional(),
  escopo: z.enum(ESCOPOS).default("individual"),
  itens: z
    .array(z.union([textoTarefa, itemEntrada]))
    .max(MAX_ITENS)
    .default([]),
});

const corpoEdicao = z.object({
  titulo: textoTarefa.optional(),
  responsaveis: listaResponsaveis.optional(),
  notas: notasSchema.nullable().optional(),
  listaId: idSchema.nullable().optional(),
  colunaId: idSchema.nullable().optional(),
  responsavelId: idSchema.nullable().optional(),
  prazo: dataSchema.nullable().optional(),
  hora: horaSchema.nullable().optional(),
  prioridade: z.enum(PRIORIDADES).optional(),
  etiquetas: z.array(idSchema).max(20).optional(),
  novasEtiquetas: z.array(z.string()).max(20).optional(),
  repeticao: repeticaoSchema.nullable().optional(),
  lembreteMinutos: z.number().int().min(0).max(10080).nullable().optional(),
  escopo: z.enum(ESCOPOS).optional(),
  ordem: z.number().int().min(0).max(1_000_000).optional(),
});

/** Hora e repetição precisam de data. */
function conferirPrazo(t: { prazo: string | null; hora: string | null; repeticao: unknown }) {
  if (!t.prazo && t.hora) throw erros.dadosInvalidos("Hora precisa de uma data.");
  if (!t.prazo && t.repeticao) throw erros.dadosInvalidos("Repetição precisa de uma data.");
}

/** Coluna da tarefa ao entrar numa lista: a pedida (se for da lista) ou a primeira aberta. */
async function colunaPara(
  ctx: Contexto,
  lista: LinhaLista,
  pedida: string | null | undefined,
  concluida = false,
): Promise<string | null> {
  const colunas = await colunasDaLista(ctx, lista.id);
  if (pedida) {
    if (!colunas.some((c) => c.id === pedida)) throw erros.dadosInvalidos("Coluna inválida.");
    return pedida;
  }
  if (concluida) return (colunas.find((c) => c.concluida) ?? colunas[0])?.id ?? null;
  return (colunas.find((c) => !c.concluida) ?? colunas[0])?.id ?? null;
}

function auditar(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  e: { acao: "incluir" | "editar"; entidade: string; id: string; antes?: unknown; depois: unknown },
) {
  return registrarAuditoria(ctx.db, acc.chave, {
    acao: e.acao,
    entidade: e.entidade,
    entidadeId: e.id,
    familiaId: acc.fid,
    usuarioId: acc.autor,
    antes: e.antes,
    depois: e.depois,
    ipHash: ipHash(ctx, req),
  });
}

type ExtrasItem = Pick<LinhaItem, "produtoId" | "quantidade" | "unidade" | "responsavelId">;
const SEM_EXTRAS: ExtrasItem = {
  produtoId: null,
  quantidade: null,
  unidade: null,
  responsavelId: null,
};

/** Novo item de checklist (sem gravar). */
function novoItem(
  acc: AcessoFin,
  tarefaId: string,
  texto: string,
  ordem: number,
  agora: Date,
  extras: ExtrasItem = SEM_EXTRAS,
): LinhaItem {
  const id = novoId();
  return {
    id,
    familiaId: acc.fid,
    tarefaId,
    textoCifrado: cifrar(acc.chave, texto, em("tarefa_item", id)("texto_cifrado")),
    feito: false,
    ordem,
    ...extras,
    criadoEm: agora,
    criadoPor: acc.autor,
    atualizadoEm: agora,
    atualizadoPor: acc.autor,
    excluidoEm: null,
    excluidoPor: null,
  };
}

/**
 * Itens novos a partir do que veio na requisição. No mercado (ou com produto), cada item vira
 * produto do cadastro (reaproveita o de mesmo nome) e leva unidade padrão e quantidade 1.
 * Rode dentro da transação da escrita.
 */
async function prepararItens(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  tarefaId: string,
  tipo: LinhaTarefa["tipo"],
  entradas: (string | ItemEntrada)[],
  primeiraOrdem: number,
): Promise<LinhaItem[]> {
  const agora = ctx.agora();
  const out: LinhaItem[] = [];
  for (const [n, bruta] of entradas.entries()) {
    const e: ItemEntrada = typeof bruta === "string" ? { texto: bruta } : bruta;
    if (e.responsavelId) await validarMembro(ctx, acc.fid, e.responsavelId);
    const ordem = primeiraOrdem + n;
    if (tipo === "mercado" || e.produtoId) {
      const p = e.produtoId
        ? await produtoUsavel(ctx, acc.fid, e.produtoId)
        : await produtoPorNome(ctx, acc, req, e.texto!);
      out.push(
        novoItem(acc, tarefaId, nomeProduto(acc.chave, p), ordem, agora, {
          produtoId: p.id,
          quantidade: e.quantidade ?? 1,
          unidade: e.unidade ?? p.unidade,
          responsavelId: e.responsavelId ?? null,
        }),
      );
    } else
      out.push(
        novoItem(acc, tarefaId, e.texto!, ordem, agora, {
          ...SEM_EXTRAS,
          quantidade: e.quantidade ?? null,
          unidade: e.unidade ?? null,
          responsavelId: e.responsavelId ?? null,
        }),
      );
  }
  return out;
}

/** Extras de um item ao copiar (repetição, levar pendentes). */
function extrasDe(i: LinhaItem): ExtrasItem {
  return {
    produtoId: i.produtoId,
    quantidade: i.quantidade,
    unidade: i.unidade,
    responsavelId: i.responsavelId,
  };
}

/** Tarefa para quem lê: etiquetas excluídas somem e vem a permissão de editar. */
function paraLeitor(
  acc: AcessoFin,
  t: LinhaTarefa,
  itens: LinhaItem[],
  lista: LinhaLista | undefined,
  etiquetasAtivas: Set<string>,
) {
  const api = tarefaParaApi(acc.chave, t, itens, lista);
  return {
    ...api,
    etiquetas: api.etiquetas.filter((e) => etiquetasAtivas.has(e)),
    podeEditar: podeEditarTarefa(acc, t, lista),
  };
}

async function lerUma(ctx: Contexto, acc: AcessoFin, id: string) {
  const { t, lista } = await tarefaDaRota(ctx, acc, id);
  return paraLeitor(
    acc,
    t,
    await itensDe(ctx, [t.id]),
    lista,
    await idsEtiquetasAtivas(ctx, acc.fid),
  );
}

/**
 * Conclui (ou pula) uma tarefa aberta. Se repete, cria a próxima da série com o checklist
 * zerado. Condicional ao status "aberta": duas conclusões ao mesmo tempo geram uma próxima só.
 */
async function concluir(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  t: LinhaTarefa,
  lista: LinhaLista | undefined,
  status: "concluida" | "pulada",
  colunaAlvo?: string,
  levarPendentes = false,
): Promise<{ id: string; proximaId: string | null; levadosPara: string | null }> {
  return emTransacao(ctx, async (ctx) => {
    const agora = ctx.agora();
    const colunaId = lista ? (colunaAlvo ?? (await colunaPara(ctx, lista, null, true))) : null;
    const campos = {
      status,
      concluidaEm: agora,
      concluidaPorMembroId: acc.membroId,
      colunaId,
      atualizadoEm: agora,
      atualizadoPor: acc.autor,
    };
    const [r] = await ctx.db
      .update(tarefa)
      .set(campos)
      .where(and(eq(tarefa.id, t.id), eq(tarefa.status, "aberta"), naoExcluido(tarefa)));
    if (r.affectedRows === 0) throw erros.conflito("Esta tarefa já foi concluída.");
    let proximaId: string | null = null;
    if (t.repeticao) {
      const id = novoId();
      const titulo = tituloDe(acc.chave, t);
      const proxima: LinhaTarefa = {
        ...t,
        id,
        tituloCifrado: cifrarTitulo(acc.chave, id, titulo),
        notasCifrado: cifrarNotas(acc.chave, id, notasDe(acc.chave, t)),
        prazo: proximaData(t.repeticao, t.prazo, hoje(ctx)),
        status: "aberta",
        concluidaEm: null,
        concluidaPorMembroId: null,
        colunaId: lista ? await colunaPara(ctx, lista, null) : null,
        proximaId: null,
        criadoEm: agora,
        criadoPor: acc.autor,
        atualizadoEm: agora,
        atualizadoPor: acc.autor,
        excluidoEm: null,
        excluidoPor: null,
      };
      const itens = (await itensDe(ctx, [t.id]))
        .sort((a, b) => a.ordem - b.ordem)
        .map((i, n) => novoItem(acc, id, itemParaApi(acc.chave, i).texto, n, agora, extrasDe(i)));
      await ctx.db.insert(tarefa).values(proxima);
      if (itens.length) await ctx.db.insert(tarefaItem).values(itens);
      await ctx.db.update(tarefa).set({ proximaId: id }).where(eq(tarefa.id, t.id));
      await auditar(ctx, acc, req, {
        acao: "incluir",
        entidade: "tarefa",
        id,
        depois: tarefaParaApi(acc.chave, proxima, itens, lista),
      });
      proximaId = id;
    }
    await auditar(ctx, acc, req, {
      acao: "editar",
      entidade: "tarefa",
      id: t.id,
      antes: tarefaParaApi(acc.chave, t, [], lista),
      depois: tarefaParaApi(acc.chave, { ...t, ...campos, proximaId }, [], lista),
    });
    // Mercado que se repete já leva todos os itens na próxima.
    const levadosPara =
      levarPendentes && t.tipo === "mercado" && !t.repeticao
        ? await levarPendentesDoMercado(ctx, acc, req, t, lista)
        : null;
    return { id: t.id, proximaId, levadosPara };
  });
}

/**
 * Copia os itens não pegos de um mercado para o próximo mercado aberto que a pessoa vê (o de
 * data mais próxima; sem data por último) ou para um mercado novo sem data. Item do mesmo
 * produto ainda não pego no destino não é repetido. Devolve o id do destino (nulo se nada a levar).
 */
async function levarPendentesDoMercado(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  t: LinhaTarefa,
  lista: LinhaLista | undefined,
): Promise<string | null> {
  const pendentes = (await itensDe(ctx, [t.id]))
    .filter((i) => !i.feito)
    .sort((a, b) => a.ordem - b.ordem);
  if (!pendentes.length) return null;
  const agora = ctx.agora();
  const outros = (await visiveis(ctx, acc, { status: ["aberta"] }))
    .filter(({ t: o }) => o.tipo === "mercado" && o.id !== t.id)
    .sort((a, b) => (a.t.prazo ?? "9999").localeCompare(b.t.prazo ?? "9999"));
  let destino = outros[0]?.t;
  if (!destino) {
    const id = novoId();
    destino = {
      ...t,
      id,
      tituloCifrado: cifrarTitulo(acc.chave, id, tituloDe(acc.chave, t)),
      notasCifrado: cifrarNotas(acc.chave, id, notasDe(acc.chave, t)),
      prazo: null,
      hora: null,
      repeticao: null,
      lembreteMinutos: null,
      status: "aberta",
      concluidaEm: null,
      concluidaPorMembroId: null,
      colunaId: lista ? await colunaPara(ctx, lista, null) : null,
      serieId: id,
      proximaId: null,
      criadoEm: agora,
      criadoPor: acc.autor,
      atualizadoEm: agora,
      atualizadoPor: acc.autor,
      excluidoEm: null,
      excluidoPor: null,
    };
    await ctx.db.insert(tarefa).values(destino);
    await auditar(ctx, acc, req, {
      acao: "incluir",
      entidade: "tarefa",
      id,
      depois: tarefaParaApi(acc.chave, destino, [], lista),
    });
  }
  const noDestino = await itensDe(ctx, [destino.id]);
  const jaTem = new Set(noDestino.filter((i) => !i.feito && i.produtoId).map((i) => i.produtoId));
  let ordem = Math.max(-1, ...noDestino.map((i) => i.ordem)) + 1;
  const novos = pendentes
    .filter((i) => !i.produtoId || !jaTem.has(i.produtoId))
    .map((i) =>
      novoItem(acc, destino.id, itemParaApi(acc.chave, i).texto, ordem++, agora, extrasDe(i)),
    );
  if (novos.length) {
    await ctx.db.insert(tarefaItem).values(novos);
    for (const item of novos)
      await auditar(ctx, acc, req, {
        acao: "incluir",
        entidade: "tarefa_item",
        id: item.id,
        depois: { tarefaId: destino.id, ...itemParaApi(acc.chave, item) },
      });
  }
  return destino.id;
}

/** Reabre uma tarefa concluída/pulada e desfaz a repetição que ela criou (se ainda aberta). */
async function reabrir(
  ctx: Contexto,
  acc: AcessoFin,
  req: FastifyRequest,
  t: LinhaTarefa,
  lista: LinhaLista | undefined,
  colunaAlvo?: string,
) {
  await emTransacao(ctx, async (ctx) => {
    let colunaId = t.colunaId;
    if (lista) {
      const colunas = await colunasDaLista(ctx, lista.id);
      const atual = colunas.find((c) => c.id === t.colunaId);
      colunaId =
        colunaAlvo ?? (!atual || atual.concluida ? await colunaPara(ctx, lista, null) : atual.id);
    }
    const campos = {
      status: "aberta" as const,
      concluidaEm: null,
      concluidaPorMembroId: null,
      proximaId: null,
      colunaId,
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const [r] = await ctx.db
      .update(tarefa)
      .set(campos)
      .where(and(eq(tarefa.id, t.id), ne(tarefa.status, "aberta"), naoExcluido(tarefa)));
    if (r.affectedRows === 0) throw erros.conflito("Esta tarefa já está aberta.");
    if (t.proximaId) {
      const [p] = await ctx.db
        .select()
        .from(tarefa)
        .where(and(eq(tarefa.id, t.proximaId), naoExcluido(tarefa)));
      if (p && p.status === "aberta")
        await excluirLogico(ctx.db, acc.chave, {
          tabela: "tarefa",
          id: p.id,
          usuarioId: acc.autor,
          familiaId: acc.fid,
        });
    }
    await auditar(ctx, acc, req, {
      acao: "editar",
      entidade: "tarefa",
      id: t.id,
      antes: tarefaParaApi(acc.chave, t, [], lista),
      depois: tarefaParaApi(acc.chave, { ...t, ...campos }, [], lista),
    });
  });
}

/** Tarefas da família que a pessoa vê (com a lista de cada uma). */
async function visiveis(
  ctx: Contexto,
  acc: AcessoFin,
  filtro: { status?: (typeof STATUS_TAREFA)[number][] },
) {
  const listas = await listasDaFamilia(ctx, acc.fid);
  const linhas = await ctx.db
    .select()
    .from(tarefa)
    .where(
      and(
        eq(tarefa.familiaId, acc.fid),
        naoExcluido(tarefa),
        ...(filtro.status ? [inArray(tarefa.status, filtro.status)] : []),
      ),
    );
  const out: { t: LinhaTarefa; lista: LinhaLista | undefined }[] = [];
  for (const t of linhas) {
    const lista = t.listaId ? listas.get(t.listaId) : undefined;
    if (await tarefaVisivel(acc, t, lista)) out.push({ t, lista });
  }
  return out;
}

function normalizar(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const filtrosLeitura = z.object({
  status: z.enum(["aberta", "concluida", "todas"]).default("aberta"),
  q: z.string().trim().max(100).optional(),
  listaId: idSchema.optional(),
  responsavelId: idSchema.optional(),
  etiquetaId: idSchema.optional(),
  prioridade: z.enum(PRIORIDADES).optional(),
  limite: z.coerce.number().int().min(1).max(1000).default(300),
});

export function rotasTarefas(app: FastifyInstance, ctx: Contexto) {
  const base = "/api/familias/:fid/tarefas";

  app.get<P>(base, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const f = filtrosLeitura.parse(req.query);
    const status =
      f.status === "todas"
        ? undefined
        : f.status === "aberta"
          ? ["aberta" as const]
          : ["concluida" as const, "pulada" as const];
    let lidas = await visiveis(ctx, acc, { status });
    if (f.listaId) lidas = lidas.filter(({ t }) => t.listaId === f.listaId);
    if (f.responsavelId) lidas = lidas.filter(({ t }) => t.responsaveis.includes(f.responsavelId!));
    if (f.etiquetaId) lidas = lidas.filter(({ t }) => t.etiquetas.includes(f.etiquetaId!));
    if (f.prioridade) lidas = lidas.filter(({ t }) => t.prioridade === f.prioridade);
    if (f.q) {
      const q = normalizar(f.q);
      lidas = lidas.filter(({ t }) =>
        normalizar(`${tituloDe(acc.chave, t)} ${notasDe(acc.chave, t) ?? ""}`).includes(q),
      );
    }
    if (f.status === "aberta")
      lidas.sort(
        (a, b) =>
          (a.t.prazo ?? "9999").localeCompare(b.t.prazo ?? "9999") ||
          (a.t.hora ?? "99").localeCompare(b.t.hora ?? "99") ||
          PESO_PRIORIDADE[a.t.prioridade] - PESO_PRIORIDADE[b.t.prioridade] ||
          a.t.ordem - b.t.ordem ||
          a.t.criadoEm.getTime() - b.t.criadoEm.getTime(),
      );
    else
      lidas.sort(
        (a, b) =>
          (b.t.concluidaEm?.getTime() ?? b.t.atualizadoEm.getTime()) -
          (a.t.concluidaEm?.getTime() ?? a.t.atualizadoEm.getTime()),
      );
    lidas = lidas.slice(0, f.limite);
    const itens = await itensDe(
      ctx,
      lidas.map(({ t }) => t.id),
    );
    const ativas = await idsEtiquetasAtivas(ctx, acc.fid);
    return lidas.map(({ t, lista }) => paraLeitor(acc, t, itens, lista, ativas));
  });

  app.get<P & { Querystring: { semanas?: string } }>(
    `${base}/relatorio`,
    { preHandler: guarda(ctx) },
    async (req) => {
      const acc = await acessoFinancas(ctx, req, req.params.fid);
      const { semanas } = z
        .object({ semanas: z.coerce.number().int().min(1).max(52).default(8) })
        .parse(req.query);
      const lidas = await visiveis(ctx, acc, {});
      const dados: TarefaRelatorio[] = lidas.map(({ t }) => ({
        id: t.id,
        titulo: tituloDe(acc.chave, t),
        status: t.status,
        listaId: t.listaId,
        etiquetas: t.etiquetas,
        membroId: t.membroId,
        responsaveis: t.responsaveis,
        serieId: t.serieId,
        repete: !!t.repeticao,
        prazo: t.prazo,
        concluidaEm: t.concluidaEm ? dataNoFuso(t.concluidaEm) : null,
        concluidaPor: t.concluidaPorMembroId,
        atualizadoEm: dataNoFuso(t.atualizadoEm),
      }));
      return relatorio(dados, hoje(ctx), semanas);
    },
  );

  app.get<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const t = await lerUma(ctx, acc, req.params.id);
    const repete = !!t.repeticao;
    let historico: {
      id: string;
      prazo: string | null;
      status: string;
      concluidaEm: Date | null;
    }[] = [];
    let sequencia: { atual: number; melhor: number } | null = null;
    if (repete) {
      const serie = await ctx.db
        .select()
        .from(tarefa)
        .where(
          and(eq(tarefa.serieId, t.serieId), eq(tarefa.familiaId, acc.fid), naoExcluido(tarefa)),
        )
        .orderBy(desc(tarefa.prazo));
      historico = serie
        .filter((s) => s.status !== "aberta")
        .slice(0, 30)
        .map((s) => ({ id: s.id, prazo: s.prazo, status: s.status, concluidaEm: s.concluidaEm }));
      const rel = relatorio(
        serie.map((s) => ({
          id: s.id,
          titulo: "",
          status: s.status,
          listaId: null,
          etiquetas: [],
          membroId: s.membroId,
          responsaveis: s.responsaveis,
          serieId: s.serieId,
          repete: true,
          prazo: s.prazo,
          concluidaEm: s.concluidaEm ? dataNoFuso(s.concluidaEm) : null,
          concluidaPor: s.concluidaPorMembroId,
          atualizadoEm: dataNoFuso(s.atualizadoEm),
        })),
        hoje(ctx),
        1,
      );
      const s = rel.sequencias[0];
      sequencia = { atual: s?.atual ?? 0, melhor: s?.melhor ?? 0 };
    }
    return { ...t, historico, sequencia };
  });

  app.post<P>(base, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = corpoNovo.parse(req.body);
    if (!acc.membroId) throw erros.dadosInvalidos("Informe o membro.");
    conferirPrazo({ prazo: d.prazo ?? null, hora: d.hora ?? null, repeticao: d.repeticao });
    const lista = d.listaId ? await listaUsavel(ctx, acc, d.listaId) : undefined;
    const responsaveis = (await responsaveisPedidos(ctx, acc.fid, d)) ?? [];
    const id = novoId();
    const agora = ctx.agora();
    const resultado = await emTransacao(ctx, async (ctx) => {
      const etiquetas = await resolverEtiquetas(ctx, acc, req, d.etiquetas, d.novasEtiquetas);
      const linha: LinhaTarefa = {
        id,
        familiaId: acc.fid,
        membroId: acc.membroId!,
        escopo: lista ? lista.escopo : d.escopo,
        listaId: lista?.id ?? null,
        colunaId: lista ? await colunaPara(ctx, lista, d.colunaId) : null,
        responsaveis,
        tipo: d.tipo,
        tituloCifrado: cifrarTitulo(acc.chave, id, d.titulo),
        notasCifrado: cifrarNotas(acc.chave, id, d.notas),
        prazo: d.prazo ?? null,
        hora: d.hora ?? null,
        prioridade: d.prioridade,
        etiquetas,
        repeticao: d.repeticao ?? null,
        lembreteMinutos: d.lembreteMinutos ?? null,
        status: "aberta",
        concluidaEm: null,
        concluidaPorMembroId: null,
        serieId: id,
        proximaId: null,
        ordem: 0,
        criadoEm: agora,
        criadoPor: acc.autor,
        atualizadoEm: agora,
        atualizadoPor: acc.autor,
        excluidoEm: null,
        excluidoPor: null,
      };
      const itens = await prepararItens(ctx, acc, req, id, d.tipo, d.itens, 0);
      await ctx.db.insert(tarefa).values(linha);
      if (itens.length) await ctx.db.insert(tarefaItem).values(itens);
      await auditar(ctx, acc, req, {
        acao: "incluir",
        entidade: "tarefa",
        id,
        depois: tarefaParaApi(acc.chave, linha, itens, lista),
      });
      return { linha, itens };
    });
    return reply
      .status(201)
      .send(
        paraLeitor(
          acc,
          resultado.linha,
          resultado.itens,
          lista,
          new Set(resultado.linha.etiquetas),
        ),
      );
  });

  app.patch<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = corpoEdicao.parse(req.body);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    if (!podeEditarTarefa(acc, t, lista)) throw erros.proibido();
    const responsaveis = await responsaveisPedidos(ctx, acc.fid, d);
    const mudaLista = d.listaId !== undefined && d.listaId !== t.listaId;
    const novaLista = mudaLista
      ? d.listaId
        ? await listaUsavel(ctx, acc, d.listaId)
        : undefined
      : lista;
    const prazo = d.prazo !== undefined ? d.prazo : t.prazo;
    const hora = d.hora !== undefined ? d.hora : t.hora;
    const repeticao = d.repeticao !== undefined ? d.repeticao : t.repeticao;
    conferirPrazo({ prazo, hora, repeticao });
    await emTransacao(ctx, async (ctx) => {
      const etiquetas =
        d.etiquetas !== undefined || d.novasEtiquetas !== undefined
          ? await resolverEtiquetas(
              ctx,
              acc,
              req,
              d.etiquetas ?? t.etiquetas,
              d.novasEtiquetas ?? [],
            )
          : undefined;
      let colunaId = t.colunaId;
      if (mudaLista)
        colunaId = novaLista
          ? await colunaPara(ctx, novaLista, d.colunaId, t.status !== "aberta")
          : null;
      else if (d.colunaId !== undefined && novaLista)
        colunaId = await colunaPara(ctx, novaLista, d.colunaId);
      const campos = {
        ...(d.titulo !== undefined && { tituloCifrado: cifrarTitulo(acc.chave, t.id, d.titulo) }),
        ...(d.notas !== undefined && { notasCifrado: cifrarNotas(acc.chave, t.id, d.notas) }),
        ...(mudaLista && { listaId: novaLista?.id ?? null }),
        ...(novaLista && { escopo: novaLista.escopo }),
        ...(!novaLista && d.escopo !== undefined && { escopo: d.escopo }),
        colunaId,
        ...(responsaveis !== undefined && { responsaveis }),
        prazo,
        hora,
        ...(d.prioridade !== undefined && { prioridade: d.prioridade }),
        ...(etiquetas !== undefined && { etiquetas }),
        repeticao,
        ...(d.lembreteMinutos !== undefined && { lembreteMinutos: d.lembreteMinutos }),
        ...(d.ordem !== undefined && { ordem: d.ordem }),
        atualizadoEm: ctx.agora(),
        atualizadoPor: acc.autor,
      };
      await ctx.db.update(tarefa).set(campos).where(eq(tarefa.id, t.id));
      await auditar(ctx, acc, req, {
        acao: "editar",
        entidade: "tarefa",
        id: t.id,
        antes: tarefaParaApi(acc.chave, t, [], lista),
        depois: tarefaParaApi(acc.chave, { ...t, ...campos }, [], novaLista),
      });
    });
    return lerUma(ctx, acc, t.id);
  });

  app.delete<PI>(`${base}/:id`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    if (!podeEditarTarefa(acc, t, lista)) throw erros.proibido();
    await excluirLogico(ctx.db, acc.chave, {
      tabela: "tarefa",
      id: t.id,
      usuarioId: acc.autor,
      familiaId: acc.fid,
    });
    return reply.status(204).send();
  });

  // ------------------------------------------------------------ ações

  app.post<PI>(`${base}/:id/concluir`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    const d = z.object({ levarPendentes: z.boolean().default(false) }).parse(req.body ?? {});
    if (t.status !== "aberta") throw erros.conflito("Esta tarefa já foi concluída.");
    const r = await concluir(ctx, acc, req, t, lista, "concluida", undefined, d.levarPendentes);
    return {
      tarefa: await lerUma(ctx, acc, r.id),
      proxima: r.proximaId ? await lerUma(ctx, acc, r.proximaId) : null,
      levadosPara: r.levadosPara,
    };
  });

  /** Pula esta vez de uma rotina: gera a próxima sem contar como feita. */
  app.post<PI>(`${base}/:id/pular`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    if (!t.repeticao) throw erros.dadosInvalidos("Só tarefa que se repete pode ser pulada.");
    if (t.status !== "aberta") throw erros.conflito("Esta tarefa já foi concluída.");
    const r = await concluir(ctx, acc, req, t, lista, "pulada");
    return {
      tarefa: await lerUma(ctx, acc, r.id),
      proxima: r.proximaId ? await lerUma(ctx, acc, r.proximaId) : null,
    };
  });

  app.post<PI>(`${base}/:id/reabrir`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    if (t.status === "aberta") throw erros.conflito("Esta tarefa já está aberta.");
    await reabrir(ctx, acc, req, t, lista);
    return lerUma(ctx, acc, t.id);
  });

  /** Move no kanban. Para a coluna "concluída" conclui; de lá para outra, reabre. */
  app.post<PI>(`${base}/:id/mover`, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({ colunaId: idSchema, ordem: z.number().int().min(0).max(1_000_000).optional() })
      .parse(req.body);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    if (!lista) throw erros.dadosInvalidos("A tarefa não está numa lista.");
    const coluna = (await colunasDaLista(ctx, lista.id)).find((c) => c.id === d.colunaId);
    if (!coluna) throw erros.dadosInvalidos("Coluna inválida.");
    if (coluna.concluida && t.status === "aberta")
      await concluir(ctx, acc, req, t, lista, "concluida", coluna.id);
    else if (!coluna.concluida && t.status !== "aberta")
      await reabrir(ctx, acc, req, t, lista, coluna.id);
    else {
      const campos = {
        colunaId: coluna.id,
        ...(d.ordem !== undefined && { ordem: d.ordem }),
        atualizadoEm: ctx.agora(),
        atualizadoPor: acc.autor,
      };
      await emTransacao(ctx, async (ctx) => {
        await ctx.db.update(tarefa).set(campos).where(eq(tarefa.id, t.id));
        await auditar(ctx, acc, req, {
          acao: "editar",
          entidade: "tarefa",
          id: t.id,
          antes: tarefaParaApi(acc.chave, t, [], lista),
          depois: tarefaParaApi(acc.chave, { ...t, ...campos }, [], lista),
        });
      });
    }
    if (d.ordem !== undefined && coluna.concluida !== (t.status !== "aberta"))
      await ctx.db.update(tarefa).set({ ordem: d.ordem }).where(eq(tarefa.id, t.id));
    return lerUma(ctx, acc, t.id);
  });

  // ------------------------------------------------------------ checklist

  app.post<PI>(`${base}/:id/itens`, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const entrada = itemEntrada.parse(req.body);
    const { t, lista } = await tarefaDaRota(ctx, acc, req.params.id);
    if (!podeEditarTarefa(acc, t, lista)) throw erros.proibido();
    const atuais = await itensDe(ctx, [t.id]);
    if (atuais.length >= MAX_ITENS) throw erros.dadosInvalidos(`No máximo ${MAX_ITENS} itens.`);
    const item = await emTransacao(ctx, async (ctx) => {
      const [item] = await prepararItens(
        ctx,
        acc,
        req,
        t.id,
        t.tipo,
        [entrada],
        Math.max(-1, ...atuais.map((i) => i.ordem)) + 1,
      );
      await ctx.db.insert(tarefaItem).values(item!);
      await auditar(ctx, acc, req, {
        acao: "incluir",
        entidade: "tarefa_item",
        id: item!.id,
        depois: { tarefaId: t.id, ...itemParaApi(acc.chave, item!) },
      });
      return item!;
    });
    return reply.status(201).send(itemParaApi(acc.chave, item));
  });

  const baseItem = `${base}/itens/:id`;

  async function itemDaRota(acc: AcessoFin, id: string) {
    const [i] = await ctx.db
      .select()
      .from(tarefaItem)
      .where(
        and(eq(tarefaItem.id, id), eq(tarefaItem.familiaId, acc.fid), naoExcluido(tarefaItem)),
      );
    if (!i) throw erros.naoEncontrado();
    const { t, lista } = await tarefaDaRota(ctx, acc, i.tarefaId);
    return { i, t, lista };
  }

  /** Marcar/desmarcar: quem vê a tarefa. O resto (texto, ordem, quantidade, quem pega): quem pode editar. */
  app.patch<PI>(baseItem, { preHandler: guarda(ctx) }, async (req) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const d = z
      .object({
        texto: textoTarefa.optional(),
        feito: z.boolean().optional(),
        ordem: z.number().int().min(0).max(1000).optional(),
        quantidade: quantidadeSchema.nullable().optional(),
        unidade: unidadeSchema.nullable().optional(),
        responsavelId: idSchema.nullable().optional(),
      })
      .parse(req.body);
    const { i, t, lista } = await itemDaRota(acc, req.params.id);
    const soMarca = Object.keys(d).every((k) => k === "feito");
    if (!soMarca && !podeEditarTarefa(acc, t, lista)) throw erros.proibido();
    if (d.responsavelId) await validarMembro(ctx, acc.fid, d.responsavelId);
    const campos = {
      ...(d.texto !== undefined && {
        textoCifrado: cifrar(acc.chave, d.texto, em("tarefa_item", i.id)("texto_cifrado")),
      }),
      ...(d.feito !== undefined && { feito: d.feito }),
      ...(d.ordem !== undefined && { ordem: d.ordem }),
      ...(d.quantidade !== undefined && { quantidade: d.quantidade }),
      ...(d.unidade !== undefined && { unidade: d.unidade }),
      ...(d.responsavelId !== undefined && { responsavelId: d.responsavelId }),
      atualizadoEm: ctx.agora(),
      atualizadoPor: acc.autor,
    };
    const novo = { ...i, ...campos };
    await emTransacao(ctx, async (ctx) => {
      await ctx.db.update(tarefaItem).set(campos).where(eq(tarefaItem.id, i.id));
      await auditar(ctx, acc, req, {
        acao: "editar",
        entidade: "tarefa_item",
        id: i.id,
        antes: itemParaApi(acc.chave, i),
        depois: itemParaApi(acc.chave, novo),
      });
    });
    return itemParaApi(acc.chave, novo);
  });

  app.delete<PI>(baseItem, { preHandler: guarda(ctx) }, async (req, reply) => {
    const acc = await acessoFinancas(ctx, req, req.params.fid);
    const { i, t, lista } = await itemDaRota(acc, req.params.id);
    if (!podeEditarTarefa(acc, t, lista)) throw erros.proibido();
    await excluirLogico(ctx.db, acc.chave, {
      tabela: "tarefa_item",
      id: i.id,
      usuarioId: acc.autor,
      familiaId: acc.fid,
    });
    return reply.status(204).send();
  });
}
