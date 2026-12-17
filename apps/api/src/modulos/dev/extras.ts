import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, usuarioDe, type Contexto } from "../../contexto.js";
import { familia, membro, usuario, visibilidade } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { TABELAS_DOMINIO } from "../../exclusao.js";
import { decifrar } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";
import { revogarTodas } from "../auth/tokens.js";
import { listarMembros } from "../familias/servico.js";
import { categoriaParaApi } from "../financas/categorias.js";
import { contaBasica } from "../financas/contas.js";
import { contaPagarParaApi } from "../financas/contas-pagar.js";
import { decifrarCentavos, em } from "../financas/comum.js";
import { lancamentoParaApi } from "../financas/lancamentos.js";
import { sugestaoParaApi } from "../financas/sugestoes.js";
import { listaParaApi, tarefaParaApi } from "../tarefas/comum.js";
import { dadosSenhaTemporaria, nomeDe } from "../usuarios.js";

/** Entidades de família que aparecem na lixeira e podem ser reativadas pelo dev. */
export const ENTIDADES_LIXEIRA = [
  "membro",
  "visibilidade",
  "categoria",
  "conta",
  "cartao_repasse",
  "lancamento",
  "conta_pagar",
  "sugestao",
  "tarefa_lista",
  "tarefa",
] as const;
type EntidadeLixeira = (typeof ENTIDADES_LIXEIRA)[number];

const POR_PAGINA = 50;

/** Dados legíveis de uma linha excluída (decifrados com a chave da família). */
async function dadosLegiveis(
  ctx: Contexto,
  entidade: EntidadeLixeira,
  chave: Buffer,
  linha: Record<string, unknown>,
): Promise<unknown> {
  // As linhas vêm de TABELAS_DOMINIO[entidade]; cada cast abaixo corresponde à tabela da entidade.
  switch (entidade) {
    case "membro": {
      const l = linha as typeof membro.$inferSelect;
      const [u] = await ctx.db.select().from(usuario).where(eq(usuario.id, l.usuarioId));
      return { usuarioId: l.usuarioId, papel: l.papel, nome: u ? nomeDe(ctx, u) : null };
    }
    case "visibilidade": {
      const l = linha as typeof visibilidade.$inferSelect;
      return { quemVe: l.quemVeId, quemEVisto: l.quemEVistoId };
    }
    case "categoria":
      return categoriaParaApi(chave, linha as Parameters<typeof categoriaParaApi>[1]);
    case "conta":
      return contaBasica(chave, linha as Parameters<typeof contaBasica>[1]);
    case "cartao_repasse": {
      const l = linha as { id: string; contaId: string; membroId: string; limiteCifrado: Buffer };
      return {
        contaId: l.contaId,
        membroId: l.membroId,
        limiteCentavos: decifrarCentavos(
          chave,
          l.limiteCifrado,
          em("cartao_repasse", l.id)("limite_cifrado"),
        ),
      };
    }
    case "lancamento":
      return lancamentoParaApi(chave, linha as Parameters<typeof lancamentoParaApi>[1]);
    case "conta_pagar":
      return contaPagarParaApi(chave, linha as Parameters<typeof contaPagarParaApi>[1]);
    case "sugestao":
      return sugestaoParaApi(chave, linha as Parameters<typeof sugestaoParaApi>[1]);
    case "tarefa_lista":
      return listaParaApi(chave, linha as Parameters<typeof listaParaApi>[1]);
    case "tarefa":
      return tarefaParaApi(chave, linha as Parameters<typeof tarefaParaApi>[1]);
  }
}

const filtrosLixeira = z.object({
  entidade: z.enum(ENTIDADES_LIXEIRA),
  familiaId: z.string().length(36).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
});

export function rotasDevExtras(app: FastifyInstance, ctx: Contexto) {
  const soDev = { preHandler: guarda(ctx, { somenteDev: true }) };

  app.get("/api/dev/familias", soDev, async (req) => {
    const autor = usuarioDe(req).id;
    // Lista nomes de famílias e membros (dados decifrados): o acesso fica registrado.
    await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
      acao: "acesso_dev",
      entidade: "familia",
      usuarioId: autor,
      depois: { rota: "GET /api/dev/familias" },
      ipHash: ipHash(ctx, req),
    });
    const linhas = await ctx.db
      .select()
      .from(familia)
      .where(isNull(familia.excluidoEm))
      .orderBy(familia.criadoEm, familia.id);
    const out = [];
    for (const f of linhas) {
      const chave = await ctx.chaves.daFamilia(f.id);
      const membros = await listarMembros(ctx, f.id);
      out.push({
        id: f.id,
        nome: decifrar(chave, f.nomeCifrado, {
          tabela: "familia",
          coluna: "nome_cifrado",
          id: f.id,
        }),
        criadoEm: f.criadoEm,
        membros: membros.map((m) => ({
          id: m.id,
          usuarioId: m.usuarioId,
          nome: m.nome,
          email: m.email,
          papel: m.papel,
          senhaTemporaria: m.senhaTemporaria,
        })),
      });
    }
    return out;
  });

  app.get("/api/dev/lixeira", soDev, async (req) => {
    const f = filtrosLixeira.parse(req.query);
    const autor = usuarioDe(req).id;
    if (f.familiaId) {
      // Família informada: o registro vai para a auditoria da própria família.
      const chave = await ctx.chaves.daFamilia(f.familiaId);
      await registrarAuditoria(ctx.db, chave, {
        acao: "acesso_dev",
        entidade: "lixeira",
        familiaId: f.familiaId,
        usuarioId: autor,
        depois: { entidade: f.entidade, pagina: f.pagina },
        ipHash: ipHash(ctx, req),
      });
    }
    const t = TABELAS_DOMINIO[f.entidade] as unknown as typeof membro;
    const linhas = (await ctx.db
      .select()
      .from(t)
      .where(and(isNotNull(t.excluidoEm), f.familiaId ? eq(t.familiaId, f.familiaId) : undefined))
      .orderBy(desc(t.excluidoEm), desc(t.id))
      .limit(POR_PAGINA + 1)
      .offset((f.pagina - 1) * POR_PAGINA)) as unknown as (Record<string, unknown> & {
      id: string;
      familiaId: string;
      excluidoEm: Date;
      excluidoPor: string | null;
    })[];
    if (!f.familiaId) {
      await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
        acao: "acesso_dev",
        entidade: "lixeira",
        usuarioId: autor,
        depois: { entidade: f.entidade, pagina: f.pagina },
        ipHash: ipHash(ctx, req),
      });
      // E também na auditoria de cada família que apareceu na página.
      const familias = new Set(linhas.slice(0, POR_PAGINA).map((l) => l.familiaId));
      for (const fid of familias) {
        await registrarAuditoria(ctx.db, await ctx.chaves.daFamilia(fid), {
          acao: "acesso_dev",
          entidade: "lixeira",
          familiaId: fid,
          usuarioId: autor,
          depois: { entidade: f.entidade, pagina: f.pagina, todasAsFamilias: true },
          ipHash: ipHash(ctx, req),
        });
      }
    }
    const itens = [];
    for (const l of linhas.slice(0, POR_PAGINA)) {
      const chave = await ctx.chaves.daFamilia(l.familiaId);
      itens.push({
        entidade: f.entidade,
        id: l.id,
        familiaId: l.familiaId,
        excluidoEm: l.excluidoEm,
        excluidoPor: l.excluidoPor,
        dados: await dadosLegiveis(ctx, f.entidade, chave, l),
      });
    }
    return { itens, pagina: f.pagina, temMais: linhas.length > POR_PAGINA };
  });

  app.post<{ Params: { id: string } }>(
    "/api/dev/usuarios/:id/resetar-senha",
    soDev,
    async (req) => {
      const autor = usuarioDe(req).id;
      const alvoId = z.string().length(36).parse(req.params.id);
      if (alvoId === autor) throw erros.conflito("Use a troca de senha para a sua própria conta.");
      const [alvo] = await ctx.db
        .select({ id: usuario.id, eDev: usuario.eDev })
        .from(usuario)
        .where(and(eq(usuario.id, alvoId), isNull(usuario.excluidoEm)));
      if (!alvo) throw erros.naoEncontrado();
      if (alvo.eDev) throw erros.proibido();
      const { senha, campos } = await dadosSenhaTemporaria(ctx);
      await emTransacao(ctx, async (ctx) => {
        await ctx.db
          .update(usuario)
          .set({ ...campos, atualizadoEm: ctx.agora(), atualizadoPor: autor })
          .where(eq(usuario.id, alvoId));
        await revogarTodas(ctx, alvoId);
        await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
          acao: "resetar_senha",
          entidade: "usuario",
          entidadeId: alvoId,
          usuarioId: autor,
          ipHash: ipHash(ctx, req),
        });
      });
      return { senhaTemporaria: senha };
    },
  );
}
