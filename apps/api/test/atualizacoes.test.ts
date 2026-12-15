import { generateKeyPairSync, verify } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ehObrigatoria, type InfoAtualizacao } from "../src/modulos/app/atualizacoes.js";
import { ambienteDeTeste } from "./apoio/app.js";

const amb = await ambienteDeTeste();
let pasta: string;
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const ID3 = "33333333-3333-4333-8333-333333333333";

async function publicar(id: string, criadoEm: string, obrigatoria: boolean) {
  const dir = join(pasta, "0.1.0", id);
  await mkdir(join(dir, "_expo", "static", "js", "android"), { recursive: true });
  await mkdir(join(dir, "assets"), { recursive: true });
  await writeFile(join(dir, "_expo", "static", "js", "android", "entry-abc.hbc"), `codigo ${id}`);
  await writeFile(join(dir, "assets", "ffff"), "png");
  await writeFile(
    join(dir, "metadata.json"),
    JSON.stringify({
      fileMetadata: {
        android: {
          bundle: "_expo/static/js/android/entry-abc.hbc",
          assets: [{ path: "assets\\ffff", ext: "png" }],
        },
      },
    }),
  );
  const info: InfoAtualizacao = {
    id,
    criadoEm,
    obrigatoria,
    mensagem: obrigatoria ? "Correção importante" : null,
  };
  await writeFile(join(dir, "info.json"), JSON.stringify(info));
}

function pedir(headers: Record<string, string>) {
  return amb.app.inject({
    method: "GET",
    url: "/api/app/atualizacoes",
    headers: { "expo-platform": "android", "expo-runtime-version": "0.1.0", ...headers },
  });
}

/** Extrai a primeira parte do multipart: nome, assinatura e JSON. */
function lerParte(corpo: string) {
  const [, parte] = corpo.split(/--cnt-[0-9a-f]+\r\n/);
  const [cab, json] = parte!.split("\r\n\r\n");
  const nome = /name="(\w+)"/.exec(cab!)![1];
  const sig = /expo-signature: sig="([^"]+)"/.exec(cab!)?.[1];
  const texto = json!.replace(/\r\n$/, "");
  return { nome, sig, texto, dados: JSON.parse(texto) };
}

beforeAll(async () => {
  await amb.reiniciar();
  pasta = await mkdtemp(join(tmpdir(), "ota-"));
  const chave = join(pasta, "chave.pem");
  await writeFile(chave, privateKey.export({ type: "pkcs8", format: "pem" }));
  amb.ctx.config.otaDir = pasta;
  amb.ctx.config.otaChavePrivada = chave;
  amb.ctx.config.urlPublica = "https://exemplo.test";
});
afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
  await amb.banco.fechar();
});

describe("regra de atualização obrigatória", () => {
  const lista: InfoAtualizacao[] = [
    { id: ID1, criadoEm: "2026-12-15T10:00:00Z", obrigatoria: true, mensagem: null },
    { id: ID2, criadoEm: "2026-12-15T11:00:00Z", obrigatoria: false, mensagem: null },
    { id: ID3, criadoEm: "2026-12-15T12:00:00Z", obrigatoria: false, mensagem: null },
  ];
  it("obrigatória pulada continua valendo para quem está atrás dela", () => {
    expect(ehObrigatoria(lista, undefined)).toBe(true); // código de fábrica
    expect(ehObrigatoria(lista, ID1)).toBe(false);
    expect(ehObrigatoria(lista, ID2)).toBe(false);
  });
});

describe("servidor de atualizações", () => {
  it("sem publicação: responde que não há atualização (assinado)", async () => {
    const r = await pedir({});
    expect(r.statusCode).toBe(200);
    expect(r.headers["expo-protocol-version"]).toBe("1");
    const p = lerParte(r.body);
    expect(p.nome).toBe("directive");
    expect(p.dados).toEqual({ type: "noUpdateAvailable" });
  });

  it("entrega a última publicação com manifesto assinado e marca obrigatória", async () => {
    await publicar(ID1, "2026-12-15T10:00:00.000Z", false);
    await publicar(ID2, "2026-12-15T11:00:00.000Z", true);
    await publicar(ID3, "2026-12-15T12:00:00.000Z", false);

    const r = await pedir({ "expo-current-update-id": ID1 });
    const p = lerParte(r.body);
    expect(p.nome).toBe("manifest");
    expect(p.dados.id).toBe(ID3);
    expect(p.dados.runtimeVersion).toBe("0.1.0");
    expect(p.dados.metadata).toEqual({ obrigatoria: "sim", mensagem: "" });
    expect(p.dados.launchAsset.url).toBe(
      `https://exemplo.test/api/app/atualizacoes/arquivo/0.1.0/${ID3}/_expo/static/js/android/entry-abc.hbc`,
    );
    expect(p.dados.assets[0].url).toContain(`/${ID3}/assets/ffff`);
    const ok = verify("RSA-SHA256", Buffer.from(p.texto), publicKey, Buffer.from(p.sig!, "base64"));
    expect(ok).toBe(true);

    // já passou da obrigatória: a última é opcional
    expect(
      lerParte((await pedir({ "expo-current-update-id": ID2 })).body).dados.metadata.obrigatoria,
    ).toBe("nao");
    // já está na última
    expect(lerParte((await pedir({ "expo-current-update-id": ID3 })).body).nome).toBe("directive");
  });

  it("serve os arquivos e recusa caminhos fora da publicação", async () => {
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/app/atualizacoes/arquivo/0.1.0/${ID3}/_expo/static/js/android/entry-abc.hbc`,
    });
    expect(r.statusCode).toBe(200);
    expect(r.body).toBe(`codigo ${ID3}`);
    expect(r.headers["cache-control"]).toContain("immutable");
    for (const url of [
      `/api/app/atualizacoes/arquivo/0.1.0/${ID3}/info.json`,
      `/api/app/atualizacoes/arquivo/0.1.0/${ID3}/..%2F..%2Fchave.pem`,
      `/api/app/atualizacoes/arquivo/..%2F/${ID3}/metadata.json`,
      `/api/app/atualizacoes/arquivo/0.1.0/nao-uuid/metadata.json`,
    ]) {
      expect((await amb.app.inject({ method: "GET", url })).statusCode, url).toBe(404);
    }
  });

  it("outra versão do app não recebe código desta versão", async () => {
    const r = await amb.app.inject({
      method: "GET",
      url: "/api/app/atualizacoes",
      headers: { "expo-platform": "android", "expo-runtime-version": "0.2.0" },
    });
    expect(lerParte(r.body).nome).toBe("directive");
    const ruim = await amb.app.inject({
      method: "GET",
      url: "/api/app/atualizacoes",
      headers: { "expo-platform": "ios", "expo-runtime-version": "0.1.0" },
    });
    expect(ruim.statusCode).toBe(400);
  });
});
