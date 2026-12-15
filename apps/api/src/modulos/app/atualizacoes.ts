import { createHash, randomBytes, sign } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Contexto } from "../../contexto.js";
import { erros } from "../../erros.js";

/**
 * Servidor de atualizações do app (protocolo expo-updates v1, manifestos assinados).
 *
 * Cada publicação fica em <otaDir>/<runtimeVersion>/<id>/ com a saída do `expo export`
 * e um info.json: { id, criadoEm, obrigatoria, mensagem }. O app só recebe atualizações
 * da mesma runtimeVersion (= versão do APK): código que exige APK novo nunca chega a um APK velho.
 */

export type InfoAtualizacao = {
  id: string;
  criadoEm: string;
  obrigatoria: boolean;
  mensagem: string | null;
};

const SEGMENTO = /^[\w.-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TIPOS: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  ttf: "font/ttf",
  otf: "font/otf",
  json: "application/json",
};

/** Publicações de uma runtimeVersion, da mais antiga para a mais nova. */
export async function listarAtualizacoes(
  ctx: Contexto,
  runtime: string,
): Promise<InfoAtualizacao[]> {
  if (!SEGMENTO.test(runtime)) return [];
  const pasta = join(ctx.config.otaDir, runtime);
  let nomes: string[];
  try {
    nomes = await readdir(pasta);
  } catch {
    return [];
  }
  const lista: InfoAtualizacao[] = [];
  for (const nome of nomes) {
    if (!UUID.test(nome)) continue;
    try {
      const info = JSON.parse(
        await readFile(join(pasta, nome, "info.json"), "utf8"),
      ) as InfoAtualizacao;
      if (info.id === nome) lista.push(info);
    } catch {
      // publicação incompleta: ignorada
    }
  }
  return lista.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}

/**
 * Obrigatória se qualquer publicação mais nova que a que o app roda for obrigatória — assim,
 * quem recusou atualizações opcionais não pula uma obrigatória que veio no meio.
 * App rodando código de fábrica (id desconhecido): conta todas as publicações.
 */
export function ehObrigatoria(lista: InfoAtualizacao[], idAtual: string | undefined): boolean {
  const i = idAtual ? lista.findIndex((a) => a.id.toLowerCase() === idAtual.toLowerCase()) : -1;
  return lista.slice(i + 1).some((a) => a.obrigatoria);
}

const hashArquivo = (dados: Buffer, alg: "sha256" | "md5", base: "base64url" | "hex") =>
  createHash(alg).update(dados).digest(base);

async function montarManifesto(
  ctx: Contexto,
  runtime: string,
  info: InfoAtualizacao,
  obrigatoria: boolean,
) {
  const pasta = join(ctx.config.otaDir, runtime, info.id);
  const meta = JSON.parse(await readFile(join(pasta, "metadata.json"), "utf8")) as {
    fileMetadata: { android: { bundle: string; assets: { path: string; ext: string }[] } };
  };
  const android = meta.fileMetadata.android;
  const url = (caminho: string) =>
    `${ctx.config.urlPublica}/api/app/atualizacoes/arquivo/${runtime}/${info.id}/${caminho}`;
  const ativo = async (caminho: string, ext: string, tipo: string) => {
    const limpo = caminho.replace(/\\/g, "/");
    const dados = await readFile(join(pasta, limpo));
    return {
      hash: hashArquivo(dados, "sha256", "base64url"),
      key: hashArquivo(dados, "md5", "hex"),
      contentType: tipo,
      fileExtension: `.${ext}`,
      url: url(limpo),
    };
  };
  return {
    id: info.id,
    createdAt: info.criadoEm,
    runtimeVersion: runtime,
    launchAsset: await ativo(android.bundle, "bundle", "application/javascript"),
    assets: await Promise.all(
      android.assets.map((a) => ativo(a.path, a.ext, TIPOS[a.ext] ?? "application/octet-stream")),
    ),
    metadata: { obrigatoria: obrigatoria ? "sim" : "nao", mensagem: info.mensagem ?? "" },
    extra: {},
  };
}

function assinar(chave: string, corpo: string): string {
  const sig = sign("RSA-SHA256", Buffer.from(corpo, "utf8"), chave).toString("base64");
  return `sig="${sig}", keyid="main"`;
}

async function responderMultipart(
  ctx: Contexto,
  reply: FastifyReply,
  parte: { nome: "manifest" | "directive"; corpo: unknown },
) {
  const chave = await readFile(ctx.config.otaChavePrivada!, "utf8");
  const json = JSON.stringify(parte.corpo);
  const fronteira = `cnt-${randomBytes(12).toString("hex")}`;
  const extensoes = JSON.stringify({ assetRequestHeaders: {} });
  const corpo = [
    `--${fronteira}`,
    `content-disposition: form-data; name="${parte.nome}"`,
    "content-type: application/json; charset=utf-8",
    `expo-signature: ${assinar(chave, json)}`,
    "",
    json,
    `--${fronteira}`,
    'content-disposition: form-data; name="extensions"',
    "content-type: application/json",
    "",
    extensoes,
    `--${fronteira}--`,
    "",
  ].join("\r\n");
  return reply
    .header("expo-protocol-version", "1")
    .header("expo-sfv-version", "0")
    .header("cache-control", "private, max-age=0")
    .header("content-type", `multipart/mixed; boundary=${fronteira}`)
    .send(corpo);
}

const cabecalho = (req: FastifyRequest, nome: string) => {
  const v = req.headers[nome];
  return Array.isArray(v) ? v[0] : v;
};

export function rotasAtualizacoes(app: FastifyInstance, ctx: Contexto) {
  // Sem login: o expo-updates não manda o token. O código entregue é o mesmo do site (público).
  app.get("/api/app/atualizacoes", async (req, reply) => {
    const plataforma = cabecalho(req, "expo-platform");
    const runtime = cabecalho(req, "expo-runtime-version");
    if (plataforma !== "android" || !runtime || !SEGMENTO.test(runtime))
      throw erros.dadosInvalidos("Plataforma ou versão inválida.");
    if (!ctx.config.otaChavePrivada) throw erros.naoEncontrado();

    const lista = await listarAtualizacoes(ctx, runtime);
    const ultima = lista[lista.length - 1];
    const atual = cabecalho(req, "expo-current-update-id");
    if (!ultima || (atual && atual.toLowerCase() === ultima.id.toLowerCase())) {
      return responderMultipart(ctx, reply, {
        nome: "directive",
        corpo: { type: "noUpdateAvailable" },
      });
    }
    const manifesto = await montarManifesto(ctx, runtime, ultima, ehObrigatoria(lista, atual));
    return responderMultipart(ctx, reply, { nome: "manifest", corpo: manifesto });
  });

  app.get<{ Params: { runtime: string; id: string; "*": string } }>(
    "/api/app/atualizacoes/arquivo/:runtime/:id/*",
    async (req, reply) => {
      const { runtime, id } = req.params;
      const relativo = normalize(req.params["*"] ?? "");
      if (
        !SEGMENTO.test(runtime) ||
        !UUID.test(id) ||
        !relativo ||
        relativo.startsWith("..") ||
        relativo.includes(`..${sep}`)
      )
        throw erros.naoEncontrado();
      const base = join(ctx.config.otaDir, runtime, id);
      const caminho = join(base, relativo);
      if (!caminho.startsWith(base + sep) || relativo === "info.json") throw erros.naoEncontrado();
      const s = await stat(caminho).catch(() => null);
      if (!s?.isFile()) throw erros.naoEncontrado();
      const ext = extname(caminho).slice(1);
      return reply
        .header(
          "content-type",
          ext === "hbc" || ext === "js"
            ? "application/javascript"
            : (TIPOS[ext] ?? "application/octet-stream"),
        )
        .header("content-length", String(s.size))
        .header("cache-control", "public, max-age=31536000, immutable")
        .send(createReadStream(caminho));
    },
  );
}
