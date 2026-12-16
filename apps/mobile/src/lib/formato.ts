const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** 12345 → "R$ 123,45" */
export function reais(centavos: number | null | undefined): string {
  if (centavos == null) return "a definir";
  return moeda.format(centavos / 100);
}

/** "123,45" | "R$ 1.234,5" | "12" → centavos (ou null se inválido). */
export function lerReais(texto: string): number | null {
  const limpo = texto
    .replace(/[^\d,.-]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  if (!limpo) return null;
  const n = Number(limpo);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** Centavos → texto editável "123,45". */
export function paraCampo(centavos: number | null | undefined): string {
  if (centavos == null) return "";
  return (centavos / 100).toFixed(2).replace(".", ",");
}

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function hojeIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function mesAtual(): string {
  return hojeIso().slice(0, 7);
}

/** "2026-12" → "dezembro de 2026" */
export function nomeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[(m ?? 1) - 1]} de ${a}`;
}

export function somarMes(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a!, m! - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "2026-12-15" → "15/12/2026" */
export function dataBr(iso: string | null | undefined): string {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** "15/12/2026" | "2026-12-15" → "2026-12-15" (ou null) */
export function lerData(texto: string): string | null {
  const t = texto.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (!m) return null;
  return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
}

/** "2026-12-15" → "15 dez" */
export function diaCurto(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[(m ?? 1) - 1]!.slice(0, 3)}`;
}

const reaisSemSimbolo = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Máscara de valor estilo app de banco: cada dígito entra pela direita, em centavos.
 * "2" → "0,02"; "20" → "0,20"; "205" → "2,05". Vazio ou zero → "".
 */
export function mascaraCentavos(texto: string, permitirNegativo = false): string {
  const negativo = permitirNegativo && texto.trim().startsWith("-");
  const digitos = texto.replace(/\D/g, "").replace(/^0+/, "").slice(0, 13);
  if (!digitos) return "";
  return (negativo ? "-" : "") + reaisSemSimbolo.format(Number(digitos) / 100);
}

/** Digita a data só com números: "15122026" → "15/12/2026". */
export function mascaraData(texto: string): string {
  const d = texto.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Células do calendário de um mês ("AAAA-MM"), semana começando no domingo; null = vazio. */
export function gradeDoMes(mes: string): (string | null)[] {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const primeiro = new Date(Date.UTC(a, m - 1, 1)).getUTCDay();
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const celulas: (string | null)[] = Array.from({ length: primeiro }, () => null);
  for (let d = 1; d <= dias; d++) celulas.push(`${mes}-${String(d).padStart(2, "0")}`);
  while (celulas.length % 7) celulas.push(null);
  return celulas;
}
