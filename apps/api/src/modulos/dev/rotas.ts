import { and, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { emailEntrada } from "../../validacao.js";
import { lerAuditoria } from "../../auditoria.js";
import { emTransacao, usuarioDe, type Contexto } from "../../contexto.js";
import { ACOES, auditoria, familia, membro } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { novoId } from "../../ids.js";
import { reativar, TABELAS_DOMINIO } from "../../exclusao.js";
import { cifrar } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";
import { registrarAuditoria } from "../../auditoria.js";
import { criarUsuario } from "../usuarios.js";
import { semearCategorias } from "../financas/categorias.js";
import { ENTIDADES_LIXEIRA, rotasDevExtras } from "./extras.js";

const POR_PAGINA = 50;

const filtros = z.object({
  familiaId: z.string().length(36).optional(),
  usuarioId: z.string().length(36).optional(),
  acao: z.enum(ACOES).optional(),
  desde: z.coerce.date().optional(),
  ate: z.coerce.date().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
});

const corpoFamilia = z.object({
  nome: z.string().trim().min(1).max(120),
  admin: z.object({ nome: z.string().trim().min(1).max(120), email: emailEntrada }),
});

const corpoReativar = z.object({
  entidade: z.enum(["usuario", ...ENTIDADES_LIXEIRA]),
  id: z.string().length(36),
});

export function rotasDev(app: FastifyInstance, ctx: Contexto) {
  const soDev = { preHandler: guarda(ctx, { somenteDev: true }) };

  app.post("/api/dev/familias", soDev, async (req, reply) => {
    const dados = corpoFamilia.parse(req.body);
    const autor = usuarioDe(req).id;
    const familiaId = novoId();
    const { chave, embrulhada } = ctx.chaves.nova(familiaId);
    const admin = await emTransacao(ctx, async (ctx) => {
      await ctx.db.insert(familia).values({
        id: familiaId,
        nomeCifrado: cifrar(chave, dados.nome, {
          tabela: "familia",
          coluna: "nome_cifrado",
          id: familiaId,
        }),
        chaveCifrada: embrulhada,
        criadoPor: autor,
        atualizadoPor: autor,
      });
      const admin = await criarUsuario(ctx, dados.admin, autor);
      await ctx.db.insert(membro).values({
        id: novoId(),
        familiaId,
        usuarioId: admin.id,
        papel: "admin_familia",
        criadoPor: autor,
        atualizadoPor: autor,
      });
      await registrarAuditoria(ctx.db, chave, {
        acao: "incluir",
        entidade: "familia",
        entidadeId: familiaId,
        familiaId,
        usuarioId: autor,
        depois: { nome: dados.nome, admin: { nome: dados.admin.nome, email: dados.admin.email } },
      });
      await semearCategorias(ctx, chave, familiaId, autor);
      return admin;
    });
    return reply
      .status(201)
      .send({ familiaId, adminId: admin.id, senhaTemporaria: admin.senhaTemporaria });
  });

  app.get("/api/dev/auditoria", soDev, async (req) => {
    const f = filtros.parse(req.query);
    // Consultar a auditoria decifra dados de famílias: o próprio acesso fica registrado.
    await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
      acao: "acesso_dev",
      entidade: "auditoria",
      usuarioId: usuarioDe(req).id,
      depois: { filtros: { ...f, desde: f.desde?.toISOString(), ate: f.ate?.toISOString() } },
    });
    const cond: SQL[] = [];
    if (f.familiaId) cond.push(eq(auditoria.familiaId, f.familiaId));
    if (f.usuarioId) cond.push(eq(auditoria.usuarioId, f.usuarioId));
    if (f.acao) cond.push(eq(auditoria.acao, f.acao));
    if (f.desde) cond.push(gte(auditoria.quando, f.desde));
    if (f.ate) cond.push(lte(auditoria.quando, f.ate));
    const linhas = await ctx.db
      .select()
      .from(auditoria)
      .where(cond.length ? and(...cond) : undefined)
      .orderBy(desc(auditoria.quando), desc(auditoria.id))
      .limit(POR_PAGINA + 1)
      .offset((f.pagina - 1) * POR_PAGINA);
    const itens = [];
    for (const l of linhas.slice(0, POR_PAGINA)) {
      const chave = l.familiaId ? await ctx.chaves.daFamilia(l.familiaId) : ctx.chaves.sistema;
      itens.push(lerAuditoria(chave, l));
    }
    return { itens, pagina: f.pagina, temMais: linhas.length > POR_PAGINA };
  });

  app.post("/api/dev/reativar", soDev, async (req) => {
    const { entidade, id } = corpoReativar.parse(req.body);
    const autor = usuarioDe(req).id;
    let familiaId: string | undefined;
    if (entidade !== "usuario") {
      // Todas as tabelas de família têm familia_id; o cast mantém a consulta tipada.
      const tabela = TABELAS_DOMINIO[entidade] as unknown as typeof membro;
      const [l] = await ctx.db
        .select({ familiaId: tabela.familiaId })
        .from(tabela)
        .where(eq(tabela.id, id));
      if (!l) throw erros.naoEncontrado();
      familiaId = l.familiaId;
    }
    const chave = familiaId ? await ctx.chaves.daFamilia(familiaId) : ctx.chaves.sistema;
    await reativar(ctx.db, chave, { tabela: entidade, id, usuarioId: autor, familiaId });
    return { ok: true };
  });

  rotasDevExtras(app, ctx);
}
