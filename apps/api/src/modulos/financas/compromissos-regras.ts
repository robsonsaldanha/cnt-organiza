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
  inicioCiclo: string;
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

/** Data do vencimento `numero` (1, 2, ...) de um ciclo, sempre contada do início (dia 31 não "anda"). */
export function dataDoVencimento(inicio: string, p: Periodicidade, numero: number): string {
  return somarMeses(inicio, (numero - 1) * passo(p));
}

/** Até onde gerar um recorrente sem prazo: 12 meses à frente (mensal) ou 2 anos (anual). */
export function horizonte(hoje: string, p: Periodicidade): string {
  return somarMeses(hoje, p === "anual" ? 24 : 12);
}

export function deveRenovar(ultimoVencimento: string, hoje: string): boolean {
  return diasEntre(hoje, ultimoVencimento) <= ANTECEDENCIA_RENOVACAO_DIAS;
}

/**
 * O que precisa existir hoje: vencimentos (já existentes são filtrados por `existentes`, o maior
 * número gerado em cada ciclo) e renovações de ciclo que já chegaram na hora.
 */
export function planejar(
  c: RegraCompromisso,
  hoje: string,
  existentes: Map<number, number> = new Map(),
): Plano {
  const plano: Plano = { gerar: [], ciclo: c.ciclo, inicioCiclo: c.inicioCiclo, renovacoes: 0 };
  if (c.status !== "ativo") return plano;
  const incluir = (ciclo: number, numero: number, vencimento: string) => {
    if (numero > (existentes.get(ciclo) ?? 0)) plano.gerar.push({ ciclo, numero, vencimento });
  };

  if (c.tipo === "unico") {
    incluir(c.ciclo, 1, c.inicioCiclo);
    return plano;
  }

  if (c.parcelas === null) {
    const ate = horizonte(hoje, c.periodicidade);
    for (let n = 1; n <= 1000; n++) {
      const data = dataDoVencimento(c.inicioCiclo, c.periodicidade, n);
      if (n > 1 && data > ate) break;
      incluir(c.ciclo, n, data);
    }
    return plano;
  }

  let ciclo = c.ciclo;
  let inicio = c.inicioCiclo;
  for (let volta = 0; volta < MAX_CICLOS_POR_VEZ; volta++) {
    for (let n = 1; n <= c.parcelas; n++)
      incluir(ciclo, n, dataDoVencimento(inicio, c.periodicidade, n));
    if (c.tipo === "parcelado" || c.aoTerminar === "encerrar") break;
    const ultimo = dataDoVencimento(inicio, c.periodicidade, c.parcelas);
    if (!deveRenovar(ultimo, hoje)) break;
    ciclo++;
    inicio = dataDoVencimento(inicio, c.periodicidade, c.parcelas + 1);
    plano.renovacoes++;
  }
  plano.ciclo = ciclo;
  plano.inicioCiclo = inicio;
  return plano;
}
