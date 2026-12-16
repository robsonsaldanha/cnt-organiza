import { and, eq, isNull, ne } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { emailEntrada } from "../../validacao.js";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, ipHash, usuarioDe, type Contexto } from "../../contexto.js";
import { membro, usuario } from "../../db/schema.js";
import { erros } from "../../erros.js";
import { excluirLogico } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { guarda } from "../auth/guarda.js";
import { revogarTodas } from "../auth/tokens.js";
import { criarUsuario, dadosSenhaTemporaria } from "../usuarios.js";
import { acessoFamilia } from "./acesso.js";
import { listarMembros, membroDaFamilia } from "./servico.js";

type P = { Params: { fid: string } };
type PM = { Params: { fid: string; mid: string } };

const corpoMembro = z.object({
  nome: z.string().trim().min(1).max(120),
  email: emailEntrada,
  // "dependente" existe no modelo, mas as telas e regras de dependente chegam numa fase futura.
  papel: z.enum(["adulto", "admin_familia"]),
});

export function rotasFamilias(app: FastifyInstance, ctx: Contexto) {
  app.get<P>("/api/familias/:fid/membros", { preHandler: guarda(ctx) }, async (req) => {
    await acessoFamilia(ctx, req, req.params.fid, "admin_familia");
    return listarMembros(ctx, req.params.fid);
  });

  app.post<P>("/api/familias/:fid/membros", { preHandler: guarda(ctx) }, async (req, reply) => {
    const fid = req.params.fid;
    const { chave } = await acessoFamilia(ctx, req, fid, "admin_familia");
    const dados = corpoMembro.parse(req.body);
    const autor = usuarioDe(req).id;
    const membroId = novoId();
    const { usuarioId, senhaTemporaria } = await emTransacao(ctx, async (ctx) => {
      const { id: usuarioId, senhaTemporaria } = await criarUsuario(ctx, dados, autor);
      await ctx.db.insert(membro).values({
        id: membroId,
        familiaId: fid,
        usuarioId,
        papel: dados.papel,
        criadoPor: autor,
        atualizadoPor: autor,
      });
      await registrarAuditoria(ctx.db, chave, {
        acao: "incluir",
        entidade: "membro",
        entidadeId: membroId,
        familiaId: fid,
        usuarioId: autor,
        depois: { nome: dados.nome, email: dados.email, papel: dados.papel },
        ipHash: ipHash(ctx, req),
      });
      return { usuarioId, senhaTemporaria };
    });
    return reply.status(201).send({ membroId, usuarioId, senhaTemporaria });
  });

  app.post<PM>(
    "/api/familias/:fid/membros/:mid/resetar-senha",
    { preHandler: guarda(ctx) },
    async (req) => {
      const { fid, mid } = req.params;
      const { chave } = await acessoFamilia(ctx, req, fid, "admin_familia");
      const alvo = await membroDaFamilia(ctx, fid, mid);
      const autor = usuarioDe(req).id;
      // A senha é da pessoa inteira: o admin desta família não pode resetar quem também é de
      // outra família, nem uma conta de suporte. Nesses casos, só o suporte reseta.
      const [u] = await ctx.db
        .select({ eDev: usuario.eDev })
        .from(usuario)
        .where(eq(usuario.id, alvo.usuarioId));
      const [outra] = await ctx.db
        .select({ id: membro.id })
        .from(membro)
        .where(
          and(
            eq(membro.usuarioId, alvo.usuarioId),
            ne(membro.familiaId, fid),
            isNull(membro.excluidoEm),
          ),
        )
        .limit(1);
      if (u?.eDev || outra)
        throw erros.conflito(
          "Esta pessoa também participa de outra família. Peça o reset de senha ao suporte.",
        );
      const { senha, campos } = await dadosSenhaTemporaria(ctx);
      await emTransacao(ctx, async (ctx) => {
        await ctx.db
          .update(usuario)
          .set({ ...campos, atualizadoEm: ctx.agora(), atualizadoPor: autor })
          .where(eq(usuario.id, alvo.usuarioId));
        await revogarTodas(ctx, alvo.usuarioId);
        await registrarAuditoria(ctx.db, chave, {
          acao: "resetar_senha",
          entidade: "usuario",
          entidadeId: alvo.usuarioId,
          familiaId: fid,
          usuarioId: autor,
          ipHash: ipHash(ctx, req),
        });
      });
      return { senhaTemporaria: senha };
    },
  );

  app.delete<PM>(
    "/api/familias/:fid/membros/:mid",
    { preHandler: guarda(ctx) },
    async (req, reply) => {
      const { fid, mid } = req.params;
      const { chave } = await acessoFamilia(ctx, req, fid, "admin_familia");
      const alvo = await membroDaFamilia(ctx, fid, mid);
      const autor = usuarioDe(req).id;
      if (alvo.usuarioId === autor)
        throw erros.conflito("Você não pode remover a si mesmo da família.");
      await excluirLogico(ctx.db, chave, {
        tabela: "membro",
        id: mid,
        usuarioId: autor,
        familiaId: fid,
      });
      return reply.status(204).send();
    },
  );
}
