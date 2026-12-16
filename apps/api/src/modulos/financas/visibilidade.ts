import { and, eq } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { usuarioDe, type Contexto } from "../../contexto.js";
import { cartaoRepasse, conta, membro, type Papel } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { acessoFamilia } from "../familias/acesso.js";
import { podeVer } from "../familias/visibilidade.js";
import type { Escopo } from "./listas.js";

/** Quem está agindo nas finanças de uma família e o que pode ver. */
export type AcessoFin = {
  fid: string;
  chave: Buffer;
  autor: string;
  viaDev: boolean;
  /** Membro de quem está agindo (dev não é membro: null). */
  membroId: string | null;
  papel: Papel | null;
  eAdmin: boolean;
  /** Membros cujos dados individuais esta pessoa vê (ela mesma + quem `podeVer`). Dev vê todos. */
  visiveis(): Promise<Set<string>>;
};

/**
 * Acesso às finanças da família. `escrita` barra dependente (o dev sempre passa, auditado
 * por `acessoFamilia`).
 */
export async function acessoFinancas(
  ctx: Contexto,
  req: FastifyRequest,
  fid: string,
  escrita = false,
): Promise<AcessoFin> {
  const a = await acessoFamilia(ctx, req, fid, "membro");
  if (escrita && a.papel === "dependente") throw erros.proibido();
  let cache: Promise<Set<string>> | null = null;
  const membroId = a.membroId ?? null;
  return {
    fid,
    chave: a.chave,
    autor: usuarioDe(req).id,
    viaDev: a.viaDev,
    membroId,
    papel: a.papel ?? null,
    eAdmin: a.papel === "admin_familia",
    visiveis() {
      cache ??= (async () => {
        const ativos = await ctx.db
          .select({ id: membro.id })
          .from(membro)
          .where(and(eq(membro.familiaId, fid), naoExcluido(membro)));
        if (a.viaDev || !membroId) return new Set(ativos.map((m) => m.id));
        const set = new Set<string>();
        for (const m of ativos) if (await podeVer(ctx.db, fid, membroId, m.id)) set.add(m.id);
        return set;
      })();
      return cache;
    },
  };
}

/** Lançamento ou conta a pagar: `familia` todos veem; `individual` só o dono e quem `podeVer`. */
export async function registroVisivel(
  acc: AcessoFin,
  r: { escopo: Escopo; membroId: string },
): Promise<boolean> {
  if (acc.viaDev || r.escopo === "familia") return true;
  return (await acc.visiveis()).has(r.membroId);
}

/** Editar/excluir: dono do registro, admin da família ou dev (e o registro precisa estar visível). */
export function podeAlterar(acc: AcessoFin, donoMembroId: string): boolean {
  return acc.viaDev || acc.eAdmin || donoMembroId === acc.membroId;
}

/** O membro existe e está ativo nesta família; senão 400 (é dado do corpo). */
export async function validarMembro(ctx: Contexto, fid: string, membroId: string): Promise<void> {
  const [m] = await ctx.db
    .select({ id: membro.id })
    .from(membro)
    .where(and(eq(membro.id, membroId), eq(membro.familiaId, fid), naoExcluido(membro)));
  if (!m) throw erros.dadosInvalidos("Membro inválido.");
}

/**
 * Dono do novo registro: quem está agindo, ou outro membro se for admin/dev.
 * Dev não é membro e precisa informar `membroId`.
 */
export async function donoDoRegistro(
  ctx: Contexto,
  acc: AcessoFin,
  pedido: string | undefined,
): Promise<string> {
  if (!pedido || pedido === acc.membroId) {
    if (!acc.membroId) throw erros.dadosInvalidos("Informe o membro.");
    return acc.membroId;
  }
  if (!acc.viaDev && !acc.eAdmin) throw erros.proibido();
  await validarMembro(ctx, acc.fid, pedido);
  return pedido;
}

export type LinhaConta = typeof conta.$inferSelect;

/** Membros com repasse ativo em cada cartão da família. */
export async function repassesAtivos(ctx: Contexto, fid: string) {
  return ctx.db
    .select()
    .from(cartaoRepasse)
    .where(and(eq(cartaoRepasse.familiaId, fid), naoExcluido(cartaoRepasse)));
}

/**
 * Conta visível: conjunta → todos; pessoal → dono + quem `podeVer` o dono + (cartão) quem tem repasse.
 * `veTudo` diz se a pessoa vê a conta inteira (e não só o próprio repasse).
 */
export async function visaoDaConta(
  acc: AcessoFin,
  c: Pick<LinhaConta, "id" | "conjunta" | "donoMembroId" | "tipo">,
  repassados: Set<string>,
): Promise<{ visivel: boolean; veTudo: boolean }> {
  if (acc.viaDev || c.conjunta) return { visivel: true, veTudo: true };
  if ((await acc.visiveis()).has(c.donoMembroId)) return { visivel: true, veTudo: true };
  if (c.tipo === "cartao_credito" && acc.membroId && repassados.has(acc.membroId))
    return { visivel: true, veTudo: false };
  return { visivel: false, veTudo: false };
}

/** Ids das contas da família que a pessoa vê (inclusive as excluídas, para o histórico). */
export async function contasQueVejo(ctx: Contexto, acc: AcessoFin): Promise<Set<string>> {
  const contas = await ctx.db.select().from(conta).where(eq(conta.familiaId, acc.fid));
  const repassados = new Map<string, Set<string>>();
  for (const r of await repassesAtivos(ctx, acc.fid)) {
    if (!repassados.has(r.contaId)) repassados.set(r.contaId, new Set());
    repassados.get(r.contaId)!.add(r.membroId);
  }
  const ids = new Set<string>();
  for (const c of contas)
    if ((await visaoDaConta(acc, c, repassados.get(c.id) ?? new Set())).visivel) ids.add(c.id);
  return ids;
}

/** Conta ativa da família que a pessoa pode usar num lançamento; senão 400. */
export async function contaUsavel(ctx: Contexto, acc: AcessoFin, contaId: string) {
  const [c] = await ctx.db
    .select()
    .from(conta)
    .where(and(eq(conta.id, contaId), eq(conta.familiaId, acc.fid), naoExcluido(conta)));
  if (!c) throw erros.dadosInvalidos("Conta inválida.");
  const repasses = await ctx.db
    .select({ membroId: cartaoRepasse.membroId })
    .from(cartaoRepasse)
    .where(and(eq(cartaoRepasse.contaId, contaId), naoExcluido(cartaoRepasse)));
  const { visivel } = await visaoDaConta(acc, c, new Set(repasses.map((r) => r.membroId)));
  if (!visivel) throw erros.dadosInvalidos("Conta inválida.");
  return c;
}
