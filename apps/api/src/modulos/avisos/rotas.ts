import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { usuarioDe, type Contexto } from "../../contexto.js";
import { aviso } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { novoId } from "../../ids.js";
import { guarda } from "../auth/guarda.js";

/** Chave do aviso: da família quando ele é sobre uma família; senão, a do sistema. */
async function chaveDoAviso(ctx: Contexto, familiaId: string | null): Promise<Buffer> {
  return familiaId ? ctx.chaves.daFamilia(familiaId) : ctx.chaves.sistema;
}

const localAviso = (id: string) => ({ tabela: "aviso", coluna: "texto_cifrado", id });

/** Cria um aviso para um usuário. */
export async function criarAviso(
  ctx: Contexto,
  dados: { usuarioId: string; familiaId?: string; tipo: string; texto: string; criadoPor?: string },
): Promise<void> {
  const id = novoId();
  const chave = await chaveDoAviso(ctx, dados.familiaId ?? null);
  await ctx.db.insert(aviso).values({
    id,
    usuarioId: dados.usuarioId,
    familiaId: dados.familiaId ?? null,
    tipo: dados.tipo,
    textoCifrado: cifrar(chave, dados.texto, localAviso(id)),
    criadoEm: ctx.agora(),
    criadoPor: dados.criadoPor ?? null,
  });
}

export function rotasAvisos(app: FastifyInstance, ctx: Contexto) {
  app.get("/api/avisos", { preHandler: guarda(ctx) }, async (req) => {
    const { id } = usuarioDe(req);
    const linhas = await ctx.db
      .select()
      .from(aviso)
      .where(and(eq(aviso.usuarioId, id), naoExcluido(aviso)))
      .orderBy(desc(aviso.criadoEm), desc(aviso.id))
      .limit(100);
    const out = [];
    for (const a of linhas)
      out.push({
        id: a.id,
        tipo: a.tipo,
        texto: decifrar(await chaveDoAviso(ctx, a.familiaId), a.textoCifrado, localAviso(a.id)),
        criadoEm: a.criadoEm,
        lido: a.lidoEm !== null,
      });
    return out;
  });

  app.post<{ Params: { id: string } }>(
    "/api/avisos/:id/lido",
    { preHandler: guarda(ctx) },
    async (req, reply) => {
      const { id } = usuarioDe(req);
      const [r] = await ctx.db
        .update(aviso)
        .set({ lidoEm: ctx.agora() })
        .where(
          and(
            eq(aviso.id, req.params.id),
            eq(aviso.usuarioId, id),
            isNull(aviso.lidoEm),
            isNull(aviso.excluidoEm),
          ),
        );
      if (r.affectedRows === 0) throw erros.naoEncontrado();
      return reply.status(204).send();
    },
  );
}
