import { diasEntre, somarMeses } from "./comum.js";

/** Regras de datas dos compromissos (puras: sem banco). Datas no formato `AAAA-MM-DD`. */

export type Periodicidade = "mensal" | "anual";

/** Renovação acontece quando faltam até 45 dias para o último vencimento do ciclo. */
export const ANTECEDENCIA_RENOVACAO_DIAS = 45;
const MAX_CICLOS_POR_VEZ = 50;

export type RegraCompromisso = {
  tipo: "unico" | "parcelado" | "recorrente";
  periodicidade: Periodicidade;
  /** Vencimentos por ciclo; nulo = sem prazo. */
  parcelas: number | null;
  aoTerminar: "encerrar" | "renovar" | "reajustar";
  ciclo: number;
  /** Âncora das datas: data do vencimento `ancoraNumero` (o dia 31 nunca "anda"). */
  inicio: string;
  /** Qual vencimento (contado desde o 1º de todos) cai em `inicio`. */
  ancoraNumero: number;
  /** Data do cadastro: nada antes dela é criado (exceto "uma vez"). */
  gerarDesde: string;
  status: "ativo" | "encerrado";
};

export type VencimentoPlanejado = { ciclo: number; numero: number; vencimento: string };

export type Plano = {
  gerar: VencimentoPlanejado[];
  /** Ciclo e início depois das renovações (iguais aos atuais se não renovou). */
  ciclo: number;
  inicioCiclo: string;
  renovacoes: number;
};

const passo = (p: Periodicidade) => (p === "anual" ? 12 : 1);

/**
 * Data do vencimento `numero` (1, 2, ... contado desde o 1º de todos), sempre contada da âncora
 * (dia 31 não "anda"). A âncora é o vencimento `ancora`, que cai em `inicio`.
 */
export function dataDoVencimento(
  inicio: string,
  p: Periodicidade,
  numero: number,
  ancora = 1,
): string {
  return somarMeses(inicio, (numero - ancora) * passo(p));
}

/** Posição do vencimento na sequência inteira do compromisso (1 = o primeiro de todos). */
export function numeroGeral(parcelas: number | null, ciclo: number, numero: number): number {
  return (ciclo - 1) * (parcelas ?? 0) + numero;
}

/** Até onde gerar um recorrente sem prazo: 12 meses à frente (mensal) ou 2 anos (anual). */
export function horizonte(hoje: string, p: Periodicidade): string {
  return somarMeses(hoje, p === "anual" ? 24 : 12);
}

export function deveRenovar(ultimoVencimento: string, hoje: string): boolean {
  return diasEntre(hoje, ultimoVencimento) <= ANTECEDENCIA_RENOVACAO_DIAS;
}

/** 1º vencimento do ciclo `ciclo` (contado a partir do 1º vencimento de todos). */
export function inicioDoCiclo(
  c: Pick<RegraCompromisso, "inicio" | "ancoraNumero" | "periodicidade" | "parcelas">,
  ciclo: number,
): string {
  return dataDoVencimento(
    c.inicio,
    c.periodicidade,
    numeroGeral(c.parcelas, ciclo, 1),
    c.ancoraNumero,
  );
}

/**
 * O que precisa existir hoje: vencimentos (já existentes são filtrados por `existentes`, o maior
 * número gerado em cada ciclo) e renovações de ciclo que já chegaram na hora. Vencimentos antes de
 * `gerarDesde` não são criados (a numeração continua: "parcela 5 de 12").
 */
export function planejar(
  c: RegraCompromisso,
  hoje: string,
  existentes: Map<number, number> = new Map(),
): Plano {
  const plano: Plano = {
    gerar: [],
    ciclo: c.ciclo,
    inicioCiclo: inicioDoCiclo(c, c.ciclo),
    renovacoes: 0,
  };
  if (c.status !== "ativo") return plano;
  const incluir = (ciclo: number, numero: number, vencimento: string) => {
    if (c.tipo !== "unico" && vencimento < c.gerarDesde) return;
    if (numero > (existentes.get(ciclo) ?? 0)) plano.gerar.push({ ciclo, numero, vencimento });
  };

  if (c.tipo === "unico") {
    incluir(c.ciclo, 1, c.inicio);
    return plano;
  }

  if (c.parcelas === null) {
    const ate = horizonte(hoje, c.periodicidade);
    let n = (existentes.get(c.ciclo) ?? 0) + 1;
    for (let passos = 0; passos < 2000; passos++, n++) {
      const data = dataDoVencimento(c.inicio, c.periodicidade, n, c.ancoraNumero);
      if (data > ate && data >= c.gerarDesde) break;
      incluir(c.ciclo, n, data);
    }
    return plano;
  }

  const parcelas = c.parcelas;
  let ciclo = c.ciclo;
  for (let volta = 0; volta < MAX_CICLOS_POR_VEZ; volta++) {
    const base = (ciclo - 1) * parcelas;
    for (let n = 1; n <= parcelas; n++)
      incluir(ciclo, n, dataDoVencimento(c.inicio, c.periodicidade, base + n, c.ancoraNumero));
    if (c.tipo === "parcelado" || c.aoTerminar === "encerrar") break;
    const ultimo = dataDoVencimento(c.inicio, c.periodicidade, base + parcelas, c.ancoraNumero);
    if (!deveRenovar(ultimo, hoje)) break;
    ciclo++;
    plano.renovacoes++;
  }
  plano.ciclo = ciclo;
  plano.inicioCiclo = inicioDoCiclo(c, ciclo);
  return plano;
}
