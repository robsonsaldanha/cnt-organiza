import { subchave } from "./seguranca/cifra.js";
import { z } from "zod";

const base64DeBytes = (nome: string, minimo: number, exato = false) =>
  z
    .string({ error: `${nome} ausente` })
    .transform((v) => Buffer.from(v, "base64"))
    .refine((b) => (exato ? b.length === minimo : b.length >= minimo), {
      message: `${nome} deve ter ${exato ? "" : "pelo menos "}${minimo} bytes em base64`,
    });

const esquema = z.object({
  DATABASE_URL: z
    .string({ error: "DATABASE_URL ausente" })
    .startsWith("mysql://", "DATABASE_URL deve começar com mysql://"),
  CHAVE_MESTRA: base64DeBytes("CHAVE_MESTRA", 32, true),
  CHAVE_HMAC: base64DeBytes("CHAVE_HMAC", 32, true),
  JWT_SEGREDO: base64DeBytes("JWT_SEGREDO", 32),
  DEV_EMAIL: z.email({ error: "DEV_EMAIL ausente ou inválido" }),
  PORTA: z.coerce.number().int().positive().default(4100),
  HOST: z.string().default("127.0.0.1"),
  APK_DIR: z.string().default("/var/www/cnt-organiza-web/apk"),
  OTA_DIR: z.string().default("/var/www/cnt-organiza-web/ota"),
  OTA_CHAVE_PRIVADA: z.string().optional(),
  URL_PUBLICA: z.url().default("https://organiza.cntoficial.com.br"),
});

export type Config = {
  databaseUrl: string;
  chaveMestra: Buffer;
  /** HMAC do e-mail (busca de usuário). Os outros usos têm subchaves próprias em `hmacs`. */
  chaveHmac: Buffer;
  hmacs: { ip: Buffer; linkApk: Buffer; sugestao: Buffer };
  jwtSegredo: Buffer;
  devEmail: string;
  porta: number;
  host: string;
  /** Pasta com cnt-organiza.apk e versao.json (fora do site estático: download só logado). */
  apkDir: string;
  /** Atualizações do app (expo-updates): <otaDir>/<runtimeVersion>/<id>/ (saída do expo export + info.json). */
  otaDir: string;
  /** Caminho do PEM que assina os manifestos (fora do repo). Sem ele, o servidor não oferece atualização. */
  otaChavePrivada: string | null;
  urlPublica: string;
};

/** Lê e valida as variáveis de ambiente. Lança listando todas as que faltam ou são inválidas. */
export function carregarConfig(env: NodeJS.ProcessEnv): Config {
  const r = esquema.safeParse(env);
  if (!r.success) {
    const problemas = r.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`).join("; ");
    throw new Error(`Configuração inválida — ${problemas}`);
  }
  const e = r.data;
  return {
    databaseUrl: e.DATABASE_URL,
    chaveMestra: e.CHAVE_MESTRA,
    chaveHmac: e.CHAVE_HMAC,
    hmacs: {
      ip: subchave(e.CHAVE_HMAC, "hmac-ip"),
      linkApk: subchave(e.CHAVE_HMAC, "hmac-link-apk"),
      sugestao: subchave(e.CHAVE_HMAC, "hmac-sugestao"),
    },
    jwtSegredo: e.JWT_SEGREDO,
    devEmail: e.DEV_EMAIL,
    porta: e.PORTA,
    host: e.HOST,
    apkDir: e.APK_DIR,
    otaDir: e.OTA_DIR,
    otaChavePrivada: e.OTA_CHAVE_PRIVADA ?? null,
    urlPublica: e.URL_PUBLICA.replace(/\/$/, ""),
  };
}
