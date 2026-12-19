import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Contexto } from "../../contexto.js";
import { tarefa, tarefaColuna, tarefaEtiqueta, tarefaItem, tarefaLista } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { cifrarOpcional, decifrarOpcional, em } from "../financas/comum.js";
import { registroVisivel, type AcessoFin } from "../financas/visibilidade.js";
import { BASES_REPETICAO, TIPOS_REPETICAO } from "./listas.js";

export type LinhaTarefa = typeof tarefa.$inferSelect;
export type LinhaLista = typeof tarefaLista.$inferSelect;
export type LinhaColuna = typeof tarefaColuna.$inferSelect;
export type LinhaItem = typeof tarefaItem.$inferSelect;
export type LinhaEtiqueta = typeof tarefaEtiqueta.$inferSelect;

// ---------------------------------------------------------------- validação

export const horaSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const repeticaoSchema = z
  .object({
    tipo: z.enum(TIPOS_REPETICAO),
    aCada: z.number().int().min(1).max(365).default(1),
    dias: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    dia: z.number().int().min(1).max(31).optional(),
    semana: z.union([z.literal(-1), z.number().int().min(1).max(4)]).optional(),
    diaSemana: z.number().int().min(0).max(6).optional(),
    base: z.enum(BASES_REPETICAO).default("prevista"),
  })
  .refine((r) => (r.semana === undefined) === (r.diaSemana === undefined), {
    message: "Semana do mês e dia da semana vão juntos.",
  });

export const textoTarefa = z.string().trim().min(1).max(300);
export const notasSchema = z.string().trim().max(5000);
export const corSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const iconeSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

// ---------------------------------------------------------------- formato da API

export function colunaParaApi(chave: Buffer, c: LinhaColuna) {
  return {
    id: c.id,
    listaId: c.listaId,
    nome: decifrar(chave, c.nomeCifrado, em("tarefa_coluna", c.id)("nome_cifrado")),
    ordem: c.ordem,
    concluida: c.concluida,
  };
}

export function listaParaApi(chave: Buffer, l: LinhaLista) {
  return {
    id: l.id,
    nome: decifrar(chave, l.nomeCifrado, em("tarefa_lista", l.id)("nome_cifrado")),
    membroId: l.membroId,
    escopo: l.escopo,
    icone: l.icone,
    cor: l.cor,
    visao: l.visao,
    ordem: l.ordem,
  };
}

export function etiquetaParaApi(chave: Buffer, e: LinhaEtiqueta) {
  return {
    id: e.id,
    nome: decifrar(chave, e.nomeCifrado, em("tarefa_etiqueta", e.id)("nome_cifrado")),
    cor: e.cor,
  };
}

export function itemParaApi(chave: Buffer, i: LinhaItem) {
  return {
    id: i.id,
    texto: decifrar(chave, i.textoCifrado, em("tarefa_item", i.id)("texto_cifrado")),
    feito: i.feito,
    ordem: i.ordem,
    produtoId: i.produtoId,
    quantidade: i.quantidade,
    unidade: i.unidade,
    responsavelId: i.responsavelId,
  };
}

export function tituloDe(chave: Buffer, t: LinhaTarefa): string {
  return decifrar(chave, t.tituloCifrado, em("tarefa", t.id)("titulo_cifrado"));
}

export function notasDe(chave: Buffer, t: LinhaTarefa): string | null {
  return decifrarOpcional(chave, t.notasCifrado, em("tarefa", t.id)("notas_cifrado"));
}

export function cifrarTitulo(chave: Buffer, id: string, titulo: string): Buffer {
  return cifrar(chave, titulo, em("tarefa", id)("titulo_cifrado"));
}

export function cifrarNotas(chave: Buffer, id: string, notas: string | null | undefined) {
  return cifrarOpcional(chave, notas || null, em("tarefa", id)("notas_cifrado"));
}

/** Tarefa no formato da API (sem as permissões de quem lê; ver `tarefaParaLeitor`). */
export function tarefaParaApi(
  chave: Buffer,
  t: LinhaTarefa,
  itens: LinhaItem[] = [],
  lista?: LinhaLista,
) {
  return {
    id: t.id,
    titulo: tituloDe(chave, t),
    notas: notasDe(chave, t),
    membroId: t.membroId,
    escopo: lista ? lista.escopo : t.escopo,
    listaId: t.listaId,
    colunaId: t.colunaId,
    tipo: t.tipo,
    responsaveis: t.responsaveis,
    /** Primeiro responsável: para apps antigos (antes de vários responsáveis). */
    responsavelId: t.responsaveis[0] ?? null,
    prazo: t.prazo,
    hora: t.hora,
    prioridade: t.prioridade,
    etiquetas: t.etiquetas,
    repeticao: t.repeticao,
    lembreteMinutos: t.lembreteMinutos,
    status: t.status,
    concluidaEm: t.concluidaEm,
    concluidaPorMembroId: t.concluidaPorMembroId,
    serieId: t.serieId,
    proximaId: t.proximaId,
    ordem: t.ordem,
    itens: itens
      .filter((i) => i.tarefaId === t.id && !i.excluidoEm)
      .sort((a, b) => a.ordem - b.ordem || a.criadoEm.getTime() - b.criadoEm.getTime())
      .map((i) => itemParaApi(chave, i)),
    criadoEm: t.criadoEm,
    atualizadoEm: t.atualizadoEm,
  };
}

// ---------------------------------------------------------------- visibilidade

/** Listas ativas da família, por id. */
export async function listasDaFamilia(ctx: Contexto, fid: string) {
  const linhas = await ctx.db
    .select()
    .from(tarefaLista)
    .where(and(eq(tarefaLista.familiaId, fid), naoExcluido(tarefaLista)));
  return new Map(linhas.map((l) => [l.id, l]));
}

export async function listaVisivel(acc: AcessoFin, l: LinhaLista): Promise<boolean> {
  return registroVisivel(acc, l);
}

/**
 * Quem vê uma tarefa: os responsáveis sempre; na lista, quem vê a lista; na caixa de entrada,
 * família → todos, individual → dono + quem o vê ("A vê B").
 */
export async function tarefaVisivel(
  acc: AcessoFin,
  t: LinhaTarefa,
  lista: LinhaLista | undefined,
): Promise<boolean> {
  if (acc.membroId && t.responsaveis.includes(acc.membroId)) return true;
  if (t.listaId) return lista ? listaVisivel(acc, lista) : false;
  return registroVisivel(acc, t);
}

/** Editar/excluir: autor, um dos responsáveis, dono da lista, admin ou dev. */
export function podeEditarTarefa(
  acc: AcessoFin,
  t: LinhaTarefa,
  lista: LinhaLista | undefined,
): boolean {
  if (acc.viaDev || acc.eAdmin) return true;
  const eu = acc.membroId;
  return !!eu && (t.membroId === eu || t.responsaveis.includes(eu) || lista?.membroId === eu);
}

/** Lista visível da família (para usar numa tarefa); senão 400. */
export async function listaUsavel(ctx: Contexto, acc: AcessoFin, id: string) {
  const [l] = await ctx.db
    .select()
    .from(tarefaLista)
    .where(
      and(eq(tarefaLista.id, id), eq(tarefaLista.familiaId, acc.fid), naoExcluido(tarefaLista)),
    );
  if (!l || !(await listaVisivel(acc, l))) throw erros.dadosInvalidos("Lista inválida.");
  return l;
}

/** Lista visível; senão 404 (é o recurso da rota). */
export async function listaDaRota(ctx: Contexto, acc: AcessoFin, id: string) {
  const [l] = await ctx.db
    .select()
    .from(tarefaLista)
    .where(
      and(eq(tarefaLista.id, id), eq(tarefaLista.familiaId, acc.fid), naoExcluido(tarefaLista)),
    );
  if (!l || !(await listaVisivel(acc, l))) throw erros.naoEncontrado();
  return l;
}

/** Colunas ativas de uma lista, em ordem. */
export async function colunasDaLista(ctx: Contexto, listaId: string) {
  return ctx.db
    .select()
    .from(tarefaColuna)
    .where(and(eq(tarefaColuna.listaId, listaId), naoExcluido(tarefaColuna)))
    .orderBy(asc(tarefaColuna.ordem), asc(tarefaColuna.criadoEm), asc(tarefaColuna.id));
}

/** Itens (checklist) ativos de várias tarefas. */
export async function itensDe(ctx: Contexto, ids: string[]): Promise<LinhaItem[]> {
  if (!ids.length) return [];
  const out: LinhaItem[] = [];
  for (let i = 0; i < ids.length; i += 500)
    out.push(
      ...(await ctx.db
        .select()
        .from(tarefaItem)
        .where(and(inArray(tarefaItem.tarefaId, ids.slice(i, i + 500)), naoExcluido(tarefaItem)))),
    );
  return out;
}

/** Tarefa visível da família com sua lista; senão 404. */
export async function tarefaDaRota(ctx: Contexto, acc: AcessoFin, id: string) {
  const [t] = await ctx.db
    .select()
    .from(tarefa)
    .where(and(eq(tarefa.id, id), eq(tarefa.familiaId, acc.fid), naoExcluido(tarefa)));
  if (!t) throw erros.naoEncontrado();
  let lista: LinhaLista | undefined;
  if (t.listaId) {
    const [l] = await ctx.db
      .select()
      .from(tarefaLista)
      .where(and(eq(tarefaLista.id, t.listaId), naoExcluido(tarefaLista)));
    lista = l;
  }
  if (!(await tarefaVisivel(acc, t, lista))) throw erros.naoEncontrado();
  return { t, lista };
}
