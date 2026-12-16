import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { ipHash, LIMITE_SENSIVEL, usuarioDe, type Contexto } from "../../contexto.js";
import { familia, membro, usuario } from "../../db/schema.js";
import { ErroApi } from "../../erros.js";
import { naoExcluido } from "../../exclusao.js";
import { decifrar } from "../../seguranca/cifra.js";
import { hashSenha, validarSenhaNova, verificarSenha } from "../../seguranca/senhas.js";
import { buscarPorEmail, emailDe, nomeDe } from "../usuarios.js";
import { guarda } from "./guarda.js";
import { criarSessao, girarSessao, revogarRefresh, revogarTodas } from "./tokens.js";

const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60_000;

const credenciaisInvalidas = () =>
  new ErroApi(401, "credenciais_invalidas", "E-mail ou senha incorretos.");

const contaBloqueada = () =>
  new ErroApi(
    423,
    "conta_bloqueada",
    "Muitas tentativas erradas. Tente de novo em alguns minutos.",
  );

// Hash fixo para gastar o mesmo tempo quando o e-mail não existe (não revela quais e-mails têm conta).
const hashFalso = hashSenha("senha-inexistente-para-tempo-constante");

const corpoLogin = z.object({ email: z.string().max(320), senha: z.string().max(200) });
const corpoRefresh = z.object({ refresh: z.string().min(1).max(200) });
const corpoTroca = z.object({ senhaAtual: z.string().max(200), senhaNova: z.string().max(200) });

/** Soma uma falha de forma atômica (tentativas paralelas não se perdem) e bloqueia no limite. */
async function contarFalha(ctx: Contexto, id: string, agora: Date): Promise<void> {
  await ctx.db
    .update(usuario)
    .set({ falhasLogin: sql`${usuario.falhasLogin} + 1` })
    .where(eq(usuario.id, id));
  await ctx.db
    .update(usuario)
    .set({ falhasLogin: 0, bloqueadoAte: new Date(agora.getTime() + BLOQUEIO_MS) })
    .where(and(eq(usuario.id, id), sql`${usuario.falhasLogin} >= ${MAX_FALHAS}`));
}

export function rotasAuth(app: FastifyInstance, ctx: Contexto) {
  app.post("/api/auth/login", { config: LIMITE_SENSIVEL }, async (req) => {
    const { email, senha } = corpoLogin.parse(req.body);
    const agora = ctx.agora();
    const u = await buscarPorEmail(ctx, email);
    if (!u || u.excluidoEm || !u.senhaHash) {
      await verificarSenha(await hashFalso, senha);
      throw credenciaisInvalidas();
    }
    // Sempre verifica a senha primeiro (mesmo tempo em todos os casos) e só revela o
    // bloqueio para quem acertou a senha: senha errada responde igual a e-mail inexistente.
    const correta = await verificarSenha(u.senhaHash, senha);
    const bloqueado = u.bloqueadoAte !== null && u.bloqueadoAte.getTime() > agora.getTime();
    if (!correta) {
      if (!bloqueado) await contarFalha(ctx, u.id, agora);
      await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
        acao: "login_falhou",
        entidade: "usuario",
        entidadeId: u.id,
        usuarioId: u.id,
        ipHash: ipHash(ctx, req),
      });
      throw credenciaisInvalidas();
    }
    if (bloqueado) throw contaBloqueada();
    if (u.senhaTemporaria && u.senhaExpiraEm && u.senhaExpiraEm.getTime() <= agora.getTime()) {
      throw new ErroApi(
        401,
        "senha_expirada",
        "Sua senha temporária expirou. Peça uma nova ao administrador.",
      );
    }
    await ctx.db
      .update(usuario)
      .set({ falhasLogin: 0, bloqueadoAte: null })
      .where(eq(usuario.id, u.id));
    await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
      acao: "login",
      entidade: "usuario",
      entidadeId: u.id,
      usuarioId: u.id,
      ipHash: ipHash(ctx, req),
    });
    return { ...(await criarSessao(ctx, u.id)), trocaSenha: u.senhaTemporaria };
  });

  app.post("/api/auth/renovar", { config: LIMITE_SENSIVEL }, async (req) => {
    const { refresh } = corpoRefresh.parse(req.body);
    const { acesso, refresh: novo } = await girarSessao(ctx, refresh);
    return { acesso, refresh: novo };
  });

  app.post("/api/auth/sair", { config: LIMITE_SENSIVEL }, async (req, reply) => {
    const { refresh } = corpoRefresh.parse(req.body);
    await revogarRefresh(ctx, refresh);
    return reply.status(204).send();
  });

  app.post(
    "/api/auth/trocar-senha",
    { config: LIMITE_SENSIVEL, preHandler: guarda(ctx, { permitirTrocaSenha: true }) },
    async (req) => {
      const { senhaAtual, senhaNova } = corpoTroca.parse(req.body);
      const { id } = usuarioDe(req);
      const [u] = await ctx.db.select().from(usuario).where(eq(usuario.id, id));
      if (!u?.senhaHash) throw credenciaisInvalidas();
      const agora = ctx.agora();
      const bloqueado = u.bloqueadoAte !== null && u.bloqueadoAte.getTime() > agora.getTime();
      // Erros de senha atual contam para o mesmo bloqueio do login: quem roubou um token de
      // acesso não pode adivinhar a senha à vontade. No bloqueio, todas as sessões caem.
      if (bloqueado || !(await verificarSenha(u.senhaHash, senhaAtual))) {
        if (!bloqueado) await contarFalha(ctx, id, agora);
        await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
          acao: "trocar_senha_falhou",
          entidade: "usuario",
          entidadeId: id,
          usuarioId: id,
          ipHash: ipHash(ctx, req),
        });
        if (bloqueado) throw contaBloqueada();
        const [depois] = await ctx.db
          .select({ ate: usuario.bloqueadoAte })
          .from(usuario)
          .where(eq(usuario.id, id));
        if (depois?.ate && depois.ate.getTime() > agora.getTime()) {
          await revogarTodas(ctx, id);
          await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
            acao: "sessoes_revogadas",
            entidade: "usuario",
            entidadeId: id,
            usuarioId: id,
            depois: { motivo: "tentativas_troca_senha" },
            ipHash: ipHash(ctx, req),
          });
          throw contaBloqueada();
        }
        throw credenciaisInvalidas();
      }
      validarSenhaNova(senhaNova);
      if (await verificarSenha(u.senhaHash, senhaNova)) {
        throw new ErroApi(400, "dados_invalidos", "A nova senha precisa ser diferente da atual.");
      }
      await ctx.db
        .update(usuario)
        .set({
          senhaHash: await hashSenha(senhaNova),
          senhaTemporaria: false,
          senhaExpiraEm: null,
          atualizadoEm: ctx.agora(),
          atualizadoPor: id,
        })
        .where(eq(usuario.id, id));
      await revogarTodas(ctx, id);
      await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
        acao: "trocar_senha",
        entidade: "usuario",
        entidadeId: id,
        usuarioId: id,
        ipHash: ipHash(ctx, req),
      });
      return criarSessao(ctx, id);
    },
  );

  app.get("/api/eu", { preHandler: guarda(ctx, { permitirTrocaSenha: true }) }, async (req) => {
    const logado = usuarioDe(req);
    const [u] = await ctx.db.select().from(usuario).where(eq(usuario.id, logado.id));
    const vinculos = await ctx.db
      .select({
        familiaId: familia.id,
        nome: familia.nomeCifrado,
        papel: membro.papel,
        membroId: membro.id,
      })
      .from(membro)
      .innerJoin(familia, eq(familia.id, membro.familiaId))
      .where(and(eq(membro.usuarioId, logado.id), naoExcluido(membro), naoExcluido(familia)));
    const familias = [];
    for (const v of vinculos) {
      const chave = await ctx.chaves.daFamilia(v.familiaId);
      familias.push({
        id: v.familiaId,
        nome: decifrar(chave, v.nome, {
          tabela: "familia",
          coluna: "nome_cifrado",
          id: v.familiaId,
        }),
        papel: v.papel,
        membroId: v.membroId,
      });
    }
    return {
      id: logado.id,
      nome: nomeDe(ctx, u!),
      email: emailDe(ctx, u!),
      eDev: logado.eDev,
      trocaSenha: logado.trocaSenha,
      familias,
    };
  });
}
