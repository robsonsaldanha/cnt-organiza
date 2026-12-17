import { and, asc, eq, like, sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Contexto } from "../../contexto.js";
import { alimentoTaco } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { guarda } from "../auth/guarda.js";

/** Mesmo formato de `nome_busca`: sem acento, minúsculas, só letras, números e espaço. */
export function normalizarBusca(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const consulta = z.object({
  q: z.string().trim().min(2).max(80),
  limite: z.coerce.number().int().min(1).max(100).default(40),
});

type Linha = typeof alimentoTaco.$inferSelect;
const paraApi = (l: Linha) => ({
  id: l.id,
  nome: l.nome,
  grupo: l.grupo,
  kcal: l.kcal,
  proteinaG: l.proteinaG ?? 0,
  carboidratoG: l.carboidratoG ?? 0,
  gorduraG: l.gorduraG ?? 0,
  fibraG: l.fibraG,
  sodioMg: l.sodioMg,
});

/**
 * Tabela TACO (dado público de referência, igual para todos): busca e consulta. Basta estar logado;
 * nenhum dado pessoal passa por aqui.
 */
export function rotasTaco(app: FastifyInstance, ctx: Contexto) {
  app.get("/api/fitness/taco", { preHandler: guarda(ctx) }, async (req) => {
    const q = consulta.parse(req.query ?? {});
    const palavras = normalizarBusca(q.q).split(" ").filter(Boolean).slice(0, 6);
    if (palavras.length === 0) throw erros.dadosInvalidos("Digite o nome do alimento.");
    const filtros: SQL[] = palavras.map((p) =>
      like(alimentoTaco.nomeBusca, `%${p.replace(/[%_]/g, "")}%`),
    );
    const linhas = await ctx.db
      .select()
      .from(alimentoTaco)
      .where(and(...filtros))
      // Quem começa com a primeira palavra vem antes; depois os nomes mais curtos.
      .orderBy(
        sql`CASE WHEN ${alimentoTaco.nomeBusca} LIKE ${`${palavras[0]}%`} THEN 0 ELSE 1 END`,
        sql`CHAR_LENGTH(${alimentoTaco.nome})`,
        asc(alimentoTaco.id),
      )
      .limit(q.limite);
    return linhas.map(paraApi);
  });

  app.get<{ Params: { id: string } }>(
    "/api/fitness/taco/:id",
    { preHandler: guarda(ctx) },
    async (req) => {
      const id = z.coerce.number().int().min(1).max(100_000).parse(req.params.id);
      const [l] = await ctx.db.select().from(alimentoTaco).where(eq(alimentoTaco.id, id));
      if (!l) throw erros.naoEncontrado();
      return paraApi(l);
    },
  );
}
