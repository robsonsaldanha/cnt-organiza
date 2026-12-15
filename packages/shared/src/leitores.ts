/**
 * Leitores de notificações bancárias. Rodam NO CELULAR: o texto bruto nunca sai do aparelho,
 * só o resultado (banco, tipo, valor, estabelecimento) vai ao servidor como sugestão.
 * São JS puro para poderem ser atualizados por OTA sem novo APK.
 */

export type BancoLido = "nubank" | "itau" | "mercado_pago" | "c6" | "caixa" | "outro";
export type TipoLido = "despesa" | "receita";
export type MetodoLido = "credito" | "debito" | "pix" | "boleto" | "transferencia";

export type Leitura = {
  banco: BancoLido;
  tipo: TipoLido | null;
  valorCentavos: number;
  estabelecimento: string | null;
  metodo: MetodoLido | null;
  finalCartao: string | null;
  /** true quando nenhum leitor específico reconheceu o texto (só achamos "R$ x"). */
  generica: boolean;
};

export type Notificacao = { pacote: string; titulo: string; texto: string };

/** Apps Android de cada banco (o usuário escolhe quais escutar). */
export const PACOTES_BANCOS: Record<Exclude<BancoLido, "outro">, string[]> = {
  nubank: ["com.nu.production"],
  itau: ["com.itau", "com.itau.empresas", "br.com.itau.pf"],
  mercado_pago: ["com.mercadopago.wallet"],
  c6: ["com.c6bank.app"],
  caixa: ["br.com.gabba.Caixa", "br.gov.caixa.tem", "br.com.caixa.caixaconectado"],
};

export const NOMES_BANCOS: Record<BancoLido, string> = {
  nubank: "Nubank",
  itau: "Itaú",
  mercado_pago: "Mercado Pago",
  c6: "C6 Bank",
  caixa: "Caixa",
  outro: "Outro",
};

export function bancoDoPacote(pacote: string): BancoLido | null {
  for (const [banco, pacotes] of Object.entries(PACOTES_BANCOS)) {
    if (pacotes.includes(pacote)) return banco as BancoLido;
  }
  return null;
}

const RE_VALOR = /R\$\s?(-?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|-?\d+(?:,\d{1,2})?)/i;

/** "R$ 1.234,56" → 123456 */
export function extrairValor(texto: string): number | null {
  const m = RE_VALOR.exec(texto);
  if (!m) return null;
  const n = Number(m[1]!.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n) || n === 0) return null;
  return Math.round(Math.abs(n) * 100);
}

function sem(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function limparEstabelecimento(s: string | undefined | null): string | null {
  if (!s) return null;
  const t = s
    .replace(/\s+(no|em|para o|com o)\s+cart[aã]o.*$/i, "")
    .replace(/\s+(em|no dia)\s+\d{1,2}\/\d{1,2}.*$/i, "")
    .replace(/\s+[àa]s\s+\d{1,2}[:h]\d{2}.*$/i, "")
    .replace(/[.,;!]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return t.length >= 2 ? t.slice(0, 80) : null;
}

function finalCartao(texto: string): string | null {
  return /final\s*(\d{4})/i.exec(texto)?.[1] ?? null;
}

const RECEITA =
  /(recebeu|recebid[oa]|recebemos|entrou|cr[eé]dito em conta|caiu na sua conta|dep[oó]sito recebido|estorno|reembolso|devolu[cç][aã]o)/i;
const DESPESA =
  /(compra|pagou|pagamento|enviad[oa]|enviou|transfer[eê]ncia enviada|saque|d[eé]bito|debitad[oa]|pix (enviado|realizado|feito)|fatura paga)/i;
const IGNORAR =
  /(fatura (fechou|fechada|dispon[ií]vel|vence)|limite (dispon[ií]vel|aumentou)|oferta|cashback dispon[ií]vel|empr[eé]stimo pr[eé]-aprovado|investimento|rendeu|token|c[oó]digo de (seguran[cç]a|verifica[cç][aã]o)|tentativa (de compra )?(negada|recusada)|n[aã]o aprovad[ao]|recusad[ao])/i;

function metodoDe(texto: string): MetodoLido | null {
  const t = sem(texto);
  if (/\bpix\b/.test(t)) return "pix";
  if (/\bboleto\b/.test(t)) return "boleto";
  if (/debito/.test(t) && !/debitad/.test(t)) return "debito";
  if (/cart[aã]o|credito|compra aprovada/.test(t)) return "credito";
  if (/transferencia|\bted\b|\bdoc\b/.test(t)) return "transferencia";
  return null;
}

/** Padrões "... em ESTABELECIMENTO", "... para FULANO", "... de FULANO" por banco. */
const PADROES_ESTABELECIMENTO: Record<BancoLido, RegExp[]> = {
  nubank: [
    /aprovada em (.+?)(?: para o cart[aã]o| no cart[aã]o|$)/i,
    /transfer[eê]ncia de R\$\s?[\d.,]+ de (.+?)(?:\.|$)/i,
    /\b(?:para|a) (.+?)(?: foi| com sucesso|\.|$)/i,
  ],
  itau: [
    / em (.+?)(?: em \d{1,2}\/| [àa]s |\.|$)/i,
    /recebido de (.+?)(?: no valor|\.|$)/i,
    /para (.+?)(?: no valor|\.|$)/i,
  ],
  mercado_pago: [
    /pagou R\$\s?[\d.,]+ (?:a|para|em) (.+?)(?:\.|$)/i,
    /recebeu R\$\s?[\d.,]+ de (.+?)(?:\.|$)/i,
    /para (.+?)(?:\.|$)/i,
  ],
  c6: [
    / em (.+?)(?: no cart[aã]o| em \d{1,2}\/|\.|$)/i,
    / de (?!R\$)(.+?)(?:\.|$)/i,
    /para (.+?)(?:\.|$)/i,
  ],
  caixa: [
    /R\$\s?[\d.,]+\s+(?:em\s+)?([A-Z0-9*][A-Z0-9 *&.'-]{2,}?)(?:\s+\d{1,2}\/\d{1,2}| cart[aã]o|$)/,
    /(?:de|para) (.+?)(?:\.|$)/i,
  ],
  outro: [/ em (.+?)(?:\.|$)/i, /para (.+?)(?:\.|$)/i, / de (?!R\$)(.+?)(?:\.|$)/i],
};

/**
 * Lê uma notificação. Devolve null quando não é movimentação (propaganda, fatura fechada,
 * código de segurança, compra recusada) ou quando não há valor.
 */
export function lerNotificacao(n: Notificacao): Leitura | null {
  const banco = bancoDoPacote(n.pacote) ?? "outro";
  const texto = `${n.titulo}. ${n.texto}`.replace(/\s+/g, " ").trim();
  if (IGNORAR.test(texto)) return null;
  const valorCentavos = extrairValor(texto);
  if (valorCentavos == null) return null;

  const ehReceita = RECEITA.test(texto);
  const ehDespesa = DESPESA.test(texto);
  const tipo: TipoLido | null =
    ehReceita && !/(compra|pagou|enviou|enviad)/i.test(texto)
      ? "receita"
      : ehDespesa
        ? "despesa"
        : null;

  let estabelecimento: string | null = null;
  for (const re of PADROES_ESTABELECIMENTO[banco]) {
    const m = re.exec(n.texto) ?? re.exec(texto);
    const e = limparEstabelecimento(m?.[1]);
    if (e && !/^R\$/.test(e)) {
      estabelecimento = e;
      break;
    }
  }

  return {
    banco,
    tipo,
    valorCentavos,
    estabelecimento,
    metodo: metodoDe(texto),
    finalCartao: finalCartao(texto),
    generica: tipo === null,
  };
}
