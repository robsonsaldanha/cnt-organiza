import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Cifra de campos sensíveis: AES-256-GCM.
 * Formato: versao(1) | iv(12) | tag(16) | dado.
 */
const VERSAO = 1;
const TAM_IV = 12;
const TAM_TAG = 16;

export class ErroCifra extends Error {
  constructor() {
    super("Não foi possível decifrar o dado.");
  }
}

export function gerarChave(): Buffer {
  return randomBytes(32);
}

function cifrarBytes(chave: Buffer, dado: Buffer): Buffer {
  const iv = randomBytes(TAM_IV);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const corpo = Buffer.concat([c.update(dado), c.final()]);
  return Buffer.concat([Buffer.from([VERSAO]), iv, c.getAuthTag(), corpo]);
}

function decifrarBytes(chave: Buffer, dado: Buffer): Buffer {
  if (dado.length < 1 + TAM_IV + TAM_TAG || dado[0] !== VERSAO) throw new ErroCifra();
  const iv = dado.subarray(1, 1 + TAM_IV);
  const tag = dado.subarray(1 + TAM_IV, 1 + TAM_IV + TAM_TAG);
  const corpo = dado.subarray(1 + TAM_IV + TAM_TAG);
  try {
    const d = createDecipheriv("aes-256-gcm", chave, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(corpo), d.final()]);
  } catch {
    throw new ErroCifra();
  }
}

export function cifrar(chave: Buffer, texto: string): Buffer {
  return cifrarBytes(chave, Buffer.from(texto, "utf8"));
}

export function decifrar(chave: Buffer, dado: Buffer): string {
  return decifrarBytes(chave, dado).toString("utf8");
}

export function cifrarJson(chave: Buffer, valor: unknown): Buffer {
  return cifrar(chave, JSON.stringify(valor));
}

export function decifrarJson<T = unknown>(chave: Buffer, dado: Buffer): T {
  return JSON.parse(decifrar(chave, dado)) as T;
}

/** Protege a chave de uma família com a chave-mestra (envelope). */
export function embrulharChave(mestra: Buffer, chave: Buffer): Buffer {
  return cifrarBytes(mestra, chave);
}

export function desembrulharChave(mestra: Buffer, embrulhada: Buffer): Buffer {
  return decifrarBytes(mestra, embrulhada);
}

/** Chave para dados do usuário (nome, e-mail), derivada da chave-mestra. */
export function chaveDoSistema(mestra: Buffer): Buffer {
  return Buffer.from(hkdfSync("sha256", mestra, Buffer.alloc(0), "cnt-organiza/sistema/v1", 32));
}

/** Subchave para um uso só, derivada (HKDF) de uma chave-raiz: vazar uma não expõe as outras. */
export function subchave(raiz: Buffer, uso: string): Buffer {
  return Buffer.from(hkdfSync("sha256", raiz, Buffer.alloc(0), `cnt-organiza/${uso}/v1`, 32));
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Hash determinístico do e-mail para busca sem expor o e-mail. */
export function hashEmail(chaveHmac: Buffer, email: string): string {
  return hmac(chaveHmac, normalizarEmail(email));
}

export function hmac(chave: Buffer, valor: string): string {
  return createHmac("sha256", chave).update(valor).digest("hex");
}
