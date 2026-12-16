import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Cifra de campos sensíveis: AES-256-GCM com AAD.
 * Formato v2: versao(1) | iv(12) | tag(16) | dado. O AAD amarra o valor ao lugar onde ele
 * mora (tabela, coluna e id da linha): copiar um cifrado para outra linha ou coluna, mesmo
 * da mesma família, faz a leitura falhar. A v1 (sem AAD) só é lida pela migração.
 */
const VERSAO = 2;
const VERSAO_LEGADA = 1;
const TAM_IV = 12;
const TAM_TAG = 16;

export class ErroCifra extends Error {
  constructor() {
    super("Não foi possível decifrar o dado.");
  }
}

/** Onde o valor cifrado mora. Vira o AAD do AES-GCM. */
export type Local = { tabela: string; coluna: string; id: string };

function aad(l: Local): Buffer {
  return Buffer.from(`cnt-organiza|${l.tabela}|${l.coluna}|${l.id}`, "utf8");
}

export function gerarChave(): Buffer {
  return randomBytes(32);
}

function cifrarBytes(chave: Buffer, dado: Buffer, extra: Buffer): Buffer {
  const iv = randomBytes(TAM_IV);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  c.setAAD(extra);
  const corpo = Buffer.concat([c.update(dado), c.final()]);
  return Buffer.concat([Buffer.from([VERSAO]), iv, c.getAuthTag(), corpo]);
}

function decifrarBytes(chave: Buffer, dado: Buffer, extra: Buffer | null): Buffer {
  const versao = extra ? VERSAO : VERSAO_LEGADA;
  if (dado.length < 1 + TAM_IV + TAM_TAG || dado[0] !== versao) throw new ErroCifra();
  const iv = dado.subarray(1, 1 + TAM_IV);
  const tag = dado.subarray(1 + TAM_IV, 1 + TAM_IV + TAM_TAG);
  const corpo = dado.subarray(1 + TAM_IV + TAM_TAG);
  try {
    const d = createDecipheriv("aes-256-gcm", chave, iv);
    if (extra) d.setAAD(extra);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(corpo), d.final()]);
  } catch {
    throw new ErroCifra();
  }
}

export function cifrar(chave: Buffer, texto: string, local: Local): Buffer {
  return cifrarBytes(chave, Buffer.from(texto, "utf8"), aad(local));
}

export function decifrar(chave: Buffer, dado: Buffer, local: Local): string {
  return decifrarBytes(chave, dado, aad(local)).toString("utf8");
}

export function cifrarJson(chave: Buffer, valor: unknown, local: Local): Buffer {
  return cifrar(chave, JSON.stringify(valor), local);
}

export function decifrarJson<T = unknown>(chave: Buffer, dado: Buffer, local: Local): T {
  return JSON.parse(decifrar(chave, dado, local)) as T;
}

/** Só para a migração: lê o formato v1 (sem AAD). */
export function decifrarLegado(chave: Buffer, dado: Buffer): Buffer {
  return decifrarBytes(chave, dado, null);
}

/** Subchave que só protege chaves de família (envelope); nunca cifra dado. */
function chaveDeEmbrulho(mestra: Buffer): Buffer {
  return subchave(mestra, "embrulho");
}

/** Protege a chave de uma família (envelope), amarrada ao id da família. */
export function embrulharChave(mestra: Buffer, chave: Buffer, familiaId: string): Buffer {
  return cifrarBytes(
    chaveDeEmbrulho(mestra),
    chave,
    aad({ tabela: "familia", coluna: "chave_cifrada", id: familiaId }),
  );
}

export function desembrulharChave(mestra: Buffer, embrulhada: Buffer, familiaId: string): Buffer {
  return decifrarBytes(
    chaveDeEmbrulho(mestra),
    embrulhada,
    aad({ tabela: "familia", coluna: "chave_cifrada", id: familiaId }),
  );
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
