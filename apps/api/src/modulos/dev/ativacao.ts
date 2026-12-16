import { and, eq, gt, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { ipHash, LIMITE_SENSIVEL, type Contexto } from "../../contexto.js";
import { ativacaoDev, usuario } from "../../db/schema.js";
import { ErroApi, erros } from "../../erros.js";
import { revogarTodas } from "../auth/tokens.js";
import { novoId } from "../../ids.js";
import { cifrar, hashEmail, normalizarEmail } from "../../seguranca/cifra.js";
import {
  gerarCodigoAtivacao,
  hashSenha,
  hashToken,
  normalizarCodigo,
  validarSenhaNova,
} from "../../seguranca/senhas.js";
import { buscarPorEmail } from "../usuarios.js";

const VALIDADE_MS = 24 * 3600_000;
const codigoInvalido = () =>
  new ErroApi(400, "codigo_invalido", "Código inválido, já usado ou expirado.");

/** Gera um código de ativação de uso único (válido 24h). Devolve o código em claro uma única vez. */
export async function gerarAtivacao(ctx: Contexto): Promise<string> {
  const codigo = gerarCodigoAtivacao();
  await ctx.db.insert(ativacaoDev).values({
    id: novoId(),
    codigoHash: hashToken(normalizarCodigo(codigo)),
    expiraEm: new Date(ctx.agora().getTime() + VALIDADE_MS),
    criadoEm: ctx.agora(),
  });
  return codigo;
}

const corpo = z.object({ codigo: z.string().min(1).max(64), senha: z.string().max(200) });

export function rotasAtivacao(app: FastifyInstance, ctx: Contexto) {
  app.post("/api/dev/ativar", { config: LIMITE_SENSIVEL }, async (req, reply) => {
    const { codigo, senha } = corpo.parse(req.body);
    validarSenhaNova(senha);
    const agora = ctx.agora();
    const email = normalizarEmail(ctx.config.devEmail);
    const existente = await buscarPorEmail(ctx, email);
    // Nunca promove uma conta comum a dev: o e-mail do dev precisa ser exclusivo.
    if (existente && !existente.eDev) {
      throw erros.conflito("O e-mail configurado para o dev já é usado por outra conta.");
    }
    const hash = hashToken(normalizarCodigo(codigo));
    const [r] = await ctx.db
      .update(ativacaoDev)
      .set({ usadoEm: agora })
      .where(
        and(
          eq(ativacaoDev.codigoHash, hash),
          isNull(ativacaoDev.usadoEm),
          gt(ativacaoDev.expiraEm, agora),
        ),
      );
    if (r.affectedRows !== 1) throw codigoInvalido();

    const senhaHash = await hashSenha(senha);
    let id: string;
    if (existente) {
      id = existente.id;
      await ctx.db
        .update(usuario)
        .set({
          senhaHash,
          eDev: true,
          senhaTemporaria: false,
          senhaExpiraEm: null,
          falhasLogin: 0,
          bloqueadoAte: null,
          excluidoEm: null,
          excluidoPor: null,
          atualizadoEm: agora,
        })
        .where(eq(usuario.id, id));
      // Reativar é também o caminho de recuperar uma conta dev comprometida.
      await revogarTodas(ctx, id);
    } else {
      id = novoId();
      await ctx.db.insert(usuario).values({
        id,
        emailHash: hashEmail(ctx.config.chaveHmac, email),
        emailCifrado: cifrar(ctx.chaves.sistema, email, {
          tabela: "usuario",
          coluna: "email_cifrado",
          id,
        }),
        nomeCifrado: cifrar(ctx.chaves.sistema, "Suporte CNT", {
          tabela: "usuario",
          coluna: "nome_cifrado",
          id,
        }),
        senhaHash,
        eDev: true,
      });
    }
    await registrarAuditoria(ctx.db, ctx.chaves.sistema, {
      acao: "ativar_dev",
      entidade: "usuario",
      entidadeId: id,
      usuarioId: id,
      ipHash: ipHash(ctx, req),
    });
    return reply.status(201).send({ ok: true });
  });
}
