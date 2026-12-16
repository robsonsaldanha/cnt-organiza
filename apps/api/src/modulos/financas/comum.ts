import { z } from "zod";
import type { Contexto } from "../../contexto.js";
import { cifrar, decifrar, type Local } from "../../seguranca/cifra.js";

/** Teto de qualquer valor em centavos (R$ 100 milhões): evita estouro e erro de digitação absurdo. */
export const MAX_CENTAVOS = 10_000_000_000;
export const MAX_PARCELAS = 120;
export const FUSO = "America/Sao_Paulo";

export const centavosPositivo = z.number().int().min(1).max(MAX_CENTAVOS);
export const centavosComSinal = z.number().int().min(-MAX_CENTAVOS).max(MAX_CENTAVOS);
export const centavosLimite = z.number().int().min(0).max(MAX_CENTAVOS);
export const idSchema = z.string().length(36);
export const textoCurto = z.string().trim().min(1).max(200);

function dataValida(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Data `AAAA-MM-DD` válida no calendário. */
export const dataSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(dataValida);
/** Mês `AAAA-MM`. */
export const mesSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

// ---------------------------------------------------------------- valores cifrados

export function cifrarCentavos(chave: Buffer, centavos: number, local: Local): Buffer {
  return cifrar(chave, String(centavos), local);
}

export function decifrarCentavos(chave: Buffer, dado: Buffer, local: Local): number {
  return Number(decifrar(chave, dado, local));
}

export function cifrarOpcional(
  chave: Buffer,
  texto: string | null | undefined,
  local: Local,
): Buffer | null {
  return texto ? cifrar(chave, texto, local) : null;
}

export function decifrarOpcional(chave: Buffer, dado: Buffer | null, local: Local): string | null {
  return dado ? decifrar(chave, dado, local) : null;
}

// ---------------------------------------------------------------- datas

/** Hoje (`AAAA-MM-DD`) no fuso do Brasil, pelo relógio do contexto. */
export function hoje(ctx: Contexto): string {
  return dataNoFuso(ctx.agora());
}

export function dataNoFuso(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function mesAtual(ctx: Contexto): string {
  return hoje(ctx).slice(0, 7);
}

/** Intervalo [inicio, fim) de um mês `AAAA-MM`, em datas `AAAA-MM-DD`. */
export function intervaloMes(mes: string): { inicio: string; fim: string } {
  return { inicio: `${mes}-01`, fim: `${somarMeses(`${mes}-01`, 1)}` };
}

/** Soma meses a uma data mantendo o dia (limitado ao último dia do mês: 31/01 + 1 = 28/02). */
export function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split("-").map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const dia = Math.min(d, ultimo);
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Diferença em dias entre duas datas `AAAA-MM-DD` (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Atalho para montar o `Local` (AAD) de uma coluna: `em("lancamento", id)("valor_cifrado")`. */
export const em =
  (tabela: string, id: string) =>
  (coluna: string): Local => ({ tabela, coluna, id });
