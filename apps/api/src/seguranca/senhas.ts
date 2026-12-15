import { hash, verify, Algorithm } from "@node-rs/argon2";
import { createHash, randomInt } from "node:crypto";
import { erros } from "../erros.js";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const OPCOES = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const TAMANHO_MINIMO_SENHA = 10;

export function hashSenha(senha: string): Promise<string> {
  return hash(senha, OPCOES);
}

export async function verificarSenha(hashGuardado: string, senha: string): Promise<boolean> {
  try {
    return await verify(hashGuardado, senha);
  } catch {
    return false;
  }
}

function sortear(tamanho: number): string {
  let s = "";
  for (let i = 0; i < tamanho; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}

export function gerarSenhaTemporaria(): string {
  return sortear(12);
}

/** Código de ativação no formato XXXX-XXXX-XXXX. */
export function gerarCodigoAtivacao(): string {
  const s = sortear(12);
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/** Normaliza o código digitado: sem hífens/espaços. Mantém maiúsculas/minúsculas (alfabeto distingue). */
export function normalizarCodigo(codigo: string): string {
  return codigo.replace(/[\s-]/g, "");
}

export function hashToken(valor: string): string {
  return createHash("sha256").update(valor).digest("hex");
}

export function validarSenhaNova(senha: string): void {
  if (senha.length < TAMANHO_MINIMO_SENHA) {
    throw erros.dadosInvalidos(
      `A senha precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`,
    );
  }
}
