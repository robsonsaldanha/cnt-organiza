import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { LIMITE_SENSIVEL, usuarioDe, type Contexto } from "../../contexto.js";
import { erros } from "../../erros.js";
import { hmac } from "../../seguranca/cifra.js";
import { guarda } from "../auth/guarda.js";

const ARQUIVO = "cnt-organiza.apk";
const VALIDADE_LINK_MS = 5 * 60 * 1000;

type InfoApk = {
  disponivel: boolean;
  versao: string | null;
  tamanhoBytes: number | null;
  publicadoEm: string | null;
  /** Número do build publicado (versionCode). */
  build: number | null;
  /** Builds abaixo deste precisam instalar o APK novo (atualização obrigatória). */
  minimoBuild: number | null;
};

async function info(ctx: Contexto): Promise<InfoApk> {
  try {
    const s = await stat(join(ctx.config.apkDir, ARQUIVO));
    let versao: string | null = null;
    let publicadoEm: string | null = s.mtime.toISOString();
    let build: number | null = null;
    let minimoBuild: number | null = null;
    try {
      const meta = JSON.parse(await readFile(join(ctx.config.apkDir, "versao.json"), "utf8")) as {
        versao?: string;
        publicadoEm?: string;
        build?: number;
        minimoBuild?: number;
      };
      versao = meta.versao ?? null;
      publicadoEm = meta.publicadoEm ?? publicadoEm;
      build = Number.isInteger(meta.build) ? meta.build! : null;
      minimoBuild = Number.isInteger(meta.minimoBuild) ? meta.minimoBuild! : null;
    } catch {
      // sem metadados: segue só com o arquivo
    }
    return { disponivel: true, versao, tamanhoBytes: s.size, publicadoEm, build, minimoBuild };
  } catch {
    return {
      disponivel: false,
      versao: null,
      tamanhoBytes: null,
      publicadoEm: null,
      build: null,
      minimoBuild: null,
    };
  }
}

/** Link curto: o navegador não manda o cabeçalho Authorization num download comum. */
export function assinarLink(ctx: Contexto, usuarioId: string, expira: number): string {
  const assinatura = hmac(ctx.config.hmacs.linkApk, `apk:${usuarioId}:${expira}`);
  return Buffer.from(`${usuarioId}.${expira}.${assinatura}`).toString("base64url");
}

function validarLink(ctx: Contexto, token: string): boolean {
  const partes = Buffer.from(token, "base64url").toString("utf8").split(".");
  if (partes.length !== 3) return false;
  const [usuarioId, expiraTxt, assinatura] = partes as [string, string, string];
  const expira = Number(expiraTxt);
  if (!Number.isFinite(expira) || expira < ctx.agora().getTime()) return false;
  const esperado = Buffer.from(hmac(ctx.config.hmacs.linkApk, `apk:${usuarioId}:${expira}`));
  const recebido = Buffer.from(assinatura);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

/** Distribuição do APK Android (fora da Play Store), só para quem tem login. */
export function rotasApp(app: FastifyInstance, ctx: Contexto) {
  app.get("/api/app/android", { preHandler: guarda(ctx) }, async () => info(ctx));

  // Público (o app confere ao abrir, mesmo antes do login): só números de versão.
  app.get("/api/app/android/versao", async () => {
    const { build, minimoBuild } = await info(ctx);
    return { build, minimoBuild };
  });

  app.post(
    "/api/app/android/link",
    { preHandler: guarda(ctx), config: LIMITE_SENSIVEL },
    async (req) => {
      const { id } = usuarioDe(req);
      if (!(await info(ctx)).disponivel) throw erros.naoEncontrado();
      const token = assinarLink(ctx, id, ctx.agora().getTime() + VALIDADE_LINK_MS);
      return { url: `/api/app/android/baixar?t=${token}` };
    },
  );

  app.get("/api/app/android/baixar", { config: LIMITE_SENSIVEL }, async (req, reply) => {
    const { t } = z.object({ t: z.string().min(10).max(400) }).parse(req.query);
    if (!validarLink(ctx, t)) throw erros.naoAutenticado();
    const i = await info(ctx);
    if (!i.disponivel) throw erros.naoEncontrado();
    return reply
      .header("Content-Type", "application/vnd.android.package-archive")
      .header("Content-Disposition", `attachment; filename="${ARQUIVO}"`)
      .header("Content-Length", String(i.tamanhoBytes))
      .header("Cache-Control", "no-store")
      .send(createReadStream(join(ctx.config.apkDir, ARQUIVO)));
  });
}
