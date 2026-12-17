/**
 * Regras puras de tarefas: próxima data de uma repetição e relatório. Sem banco, sem relógio:
 * as datas são `AAAA-MM-DD` e "hoje" vem de quem chama.
 */
import type { BaseRepeticao, TipoRepeticao } from "./listas.js";

export type Repeticao = {
  tipo: TipoRepeticao;
  /** A cada N dias/semanas/meses/anos. */
  aCada: number;
  /** Semanal: dias da semana (0 = domingo). Vazio = o mesmo dia da semana da data prevista. */
  dias?: number[];
  /** Mensal/anual: dia do mês de referência (31 = último dia nos meses curtos). */
  dia?: number;
  /** Mensal: semana do mês (1 a 4, −1 = última) com `diaSemana`, como "última sexta". */
  semana?: number;
  diaSemana?: number;
  base: BaseRepeticao;
};

function partes(data: string): [number, number, number] {
  return data.split("-").map(Number) as [number, number, number];
}

function iso(a: number, m: number, d: number): string {
  return `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function somarDias(data: string, dias: number): string {
  const [a, m, d] = partes(data);
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function ultimoDia(a: number, m: number): number {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

function diaDaSemana(data: string): number {
  const [a, m, d] = partes(data);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Mês `meses` à frente de `data`, no dia `dia` (limitado ao último dia do mês). */
function mesAFrente(data: string, meses: number, dia: number): string {
  const [a, m] = partes(data);
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return iso(ano, mes, Math.min(dia, ultimoDia(ano, mes)));
}

/** N-ésimo `diaSemana` do mês de `data` (semana −1 = último). */
function ordinalNoMes(data: string, semana: number, diaSemana: number): string {
  const [a, m] = partes(data);
  if (semana === -1) {
    const ult = iso(a, m, ultimoDia(a, m));
    return somarDias(ult, -((diaDaSemana(ult) - diaSemana + 7) % 7));
  }
  const primeiro = iso(a, m, 1);
  return somarDias(primeiro, ((diaSemana - diaDaSemana(primeiro) + 7) % 7) + (semana - 1) * 7);
}

/** Um passo da regra a partir de `ref`. */
function passo(r: Repeticao, ref: string): string {
  const n = Math.max(1, r.aCada);
  switch (r.tipo) {
    case "diaria":
      return somarDias(ref, n);
    case "semanal": {
      const dias = [...new Set(r.dias ?? [])].sort((x, y) => x - y);
      if (!dias.length) return somarDias(ref, 7 * n);
      const hojeSem = diaDaSemana(ref);
      const depois = dias.find((d) => d > hojeSem);
      if (depois !== undefined) return somarDias(ref, depois - hojeSem);
      // Volta ao domingo da semana de ref, pula N semanas e pega o primeiro dia escolhido.
      return somarDias(ref, -hojeSem + 7 * n + dias[0]!);
    }
    case "mensal": {
      if (r.semana !== undefined && r.diaSemana !== undefined)
        return ordinalNoMes(mesAFrente(ref, n, 1), r.semana, r.diaSemana);
      return mesAFrente(ref, n, r.dia ?? partes(ref)[2]);
    }
    case "anual":
      return mesAFrente(ref, 12 * n, r.dia ?? partes(ref)[2]);
  }
}

/**
 * Próxima data de uma tarefa repetida, ao ser concluída em `concluidaEm`.
 * Base "prevista": anda pela regra a partir da data prevista até passar do dia da conclusão
 * (concluir atrasado não cria outra já atrasada). Base "conclusão": um passo a partir dela.
 */
export function proximaData(r: Repeticao, prevista: string | null, concluidaEm: string): string {
  if (r.base === "conclusao" || !prevista) return passo(r, concluidaEm);
  let p = passo(r, prevista);
  for (let i = 0; p <= concluidaEm && i < 5000; i++) p = passo(r, p);
  return p;
}

// ---------------------------------------------------------------- relatório

export type TarefaRelatorio = {
  id: string;
  titulo: string;
  status: "aberta" | "concluida" | "pulada";
  listaId: string | null;
  etiquetas: string[];
  membroId: string;
  responsavelId: string | null;
  serieId: string | null;
  repete: boolean;
  prazo: string | null;
  /** Dia da conclusão (`AAAA-MM-DD`, fuso do Brasil). */
  concluidaEm: string | null;
  /** Membro que concluiu. */
  concluidaPor: string | null;
  atualizadoEm: string;
};

function segundaDaSemana(data: string): string {
  return somarDias(data, -((diaDaSemana(data) + 6) % 7));
}

function contar<K>(mapa: Map<K, { concluidas: number; abertas: number }>, k: K) {
  let v = mapa.get(k);
  if (!v) mapa.set(k, (v = { concluidas: 0, abertas: 0 }));
  return v;
}

/** Relatório das últimas `semanas` semanas (de segunda a domingo) até `hoje`. */
export function relatorio(tarefas: TarefaRelatorio[], hoje: string, semanas: number) {
  const ultima = segundaDaSemana(hoje);
  const inicio = somarDias(ultima, -7 * (semanas - 1));
  const porSemana = Array.from({ length: semanas }, (_, i) => ({
    inicio: somarDias(inicio, 7 * i),
    concluidas: 0,
  }));
  const concluidasNoPeriodo = tarefas.filter(
    (t) => t.status === "concluida" && t.concluidaEm && t.concluidaEm >= inicio,
  );
  const pessoas = new Map<string, number>();
  const prazo = { noPrazo: 0, atrasadas: 0, semPrazo: 0 };
  const listas = new Map<string | null, { concluidas: number; abertas: number }>();
  const etiquetas = new Map<string, { concluidas: number; abertas: number }>();
  for (const t of concluidasNoPeriodo) {
    const s = porSemana[Math.floor(diasEntre(inicio, t.concluidaEm!) / 7)];
    if (s) s.concluidas++;
    if (t.concluidaPor) pessoas.set(t.concluidaPor, (pessoas.get(t.concluidaPor) ?? 0) + 1);
    if (!t.prazo) prazo.semPrazo++;
    else if (t.concluidaEm! <= t.prazo) prazo.noPrazo++;
    else prazo.atrasadas++;
    contar(listas, t.listaId).concluidas++;
    for (const e of t.etiquetas) contar(etiquetas, e).concluidas++;
  }
  const abertas = tarefas.filter((t) => t.status === "aberta");
  for (const t of abertas) {
    contar(listas, t.listaId).abertas++;
    for (const e of t.etiquetas) contar(etiquetas, e).abertas++;
  }
  const total = (v: { concluidas: number; abertas: number }) => v.concluidas + v.abertas;

  // Sequências: ocorrências seguidas concluídas no prazo, por série de rotina.
  const series = new Map<string, TarefaRelatorio[]>();
  for (const t of tarefas)
    if (t.repete && t.serieId) {
      if (!series.has(t.serieId)) series.set(t.serieId, []);
      series.get(t.serieId)!.push(t);
    }
  const sequencias = [];
  for (const [serieId, ocorrencias] of series) {
    const ordenadas = ocorrencias
      .filter((o) => o.status !== "aberta" || (o.prazo !== null && o.prazo < hoje))
      .sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? ""));
    let atual = 0;
    let melhor = 0;
    for (const o of ordenadas) {
      const ok =
        o.status === "concluida" &&
        (!o.prazo || (o.concluidaEm !== null && o.concluidaEm <= o.prazo));
      atual = ok ? atual + 1 : 0;
      melhor = Math.max(melhor, atual);
    }
    const ultima = ocorrencias.reduce((a, b) => ((b.prazo ?? "") > (a.prazo ?? "") ? b : a));
    sequencias.push({ serieId, titulo: ultima.titulo, atual, melhor });
  }
  sequencias.sort((a, b) => b.atual - a.atual || b.melhor - a.melhor);

  const paradas = abertas
    .map((t) => ({ id: t.id, titulo: t.titulo, dias: diasEntre(t.atualizadoEm, hoje) }))
    .filter((p) => p.dias >= 7)
    .sort((a, b) => b.dias - a.dias)
    .slice(0, 5);

  return {
    inicio,
    porSemana,
    porPessoa: [...pessoas]
      .map(([membroId, concluidas]) => ({ membroId, concluidas }))
      .sort((a, b) => b.concluidas - a.concluidas),
    prazo,
    porLista: [...listas]
      .map(([listaId, v]) => ({ listaId, ...v }))
      .sort((a, b) => total(b) - total(a)),
    porEtiqueta: [...etiquetas]
      .map(([etiquetaId, v]) => ({ etiquetaId, ...v }))
      .sort((a, b) => total(b) - total(a)),
    sequencias,
    paradas,
  };
}
