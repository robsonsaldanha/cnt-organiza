/**
 * Regras puras das telas de tarefas (sem React): visões, rótulos e lembretes. Testadas em
 * `test/tarefas.test.ts`.
 */
import type { Repeticao, Tarefa } from "./tarefas";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return t.toISOString().slice(0, 10);
}

function diaDaSemana(data: string): number {
  return new Date(`${data}T00:00:00Z`).getUTCDay();
}

/** Tarefa "minha" para Hoje/7 dias/lembretes: sou um dos responsáveis, ou ninguém é. */
export function eMinha(t: Tarefa, membroId: string | undefined): boolean {
  return t.responsaveis.length === 0 || (!!membroId && t.responsaveis.includes(membroId));
}

/** Hoje: atrasadas e de hoje. */
export function visaoHoje(abertas: Tarefa[], hoje: string): Tarefa[] {
  return abertas.filter((t) => t.prazo !== null && t.prazo <= hoje);
}

/** Próximos 7 dias (amanhã até hoje+7), agrupados por dia. */
export function visaoSemana(abertas: Tarefa[], hoje: string): { dia: string; tarefas: Tarefa[] }[] {
  const fim = somarDias(hoje, 7);
  const grupos = new Map<string, Tarefa[]>();
  for (const t of abertas)
    if (t.prazo && t.prazo > hoje && t.prazo <= fim) {
      if (!grupos.has(t.prazo)) grupos.set(t.prazo, []);
      grupos.get(t.prazo)!.push(t);
    }
  return [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, tarefas]) => ({ dia, tarefas }));
}

/** Caixa de entrada: sem lista. */
export function visaoEntrada(abertas: Tarefa[]): Tarefa[] {
  return abertas.filter((t) => !t.listaId);
}

/** Lista agrupada por prazo: Atrasadas, Hoje, Amanhã, Próximos dias, Depois, Sem data. */
export function gruposPorPrazo(tarefas: Tarefa[], hoje: string) {
  const amanha = somarDias(hoje, 1);
  const semana = somarDias(hoje, 7);
  const nomes = ["Atrasadas", "Hoje", "Amanhã", "Próximos 7 dias", "Depois", "Sem data"] as const;
  const grupos = new Map<string, Tarefa[]>(nomes.map((n) => [n, []]));
  for (const t of tarefas) {
    const g = !t.prazo
      ? "Sem data"
      : t.prazo < hoje
        ? "Atrasadas"
        : t.prazo === hoje
          ? "Hoje"
          : t.prazo === amanha
            ? "Amanhã"
            : t.prazo <= semana
              ? "Próximos 7 dias"
              : "Depois";
    grupos.get(g)!.push(t);
  }
  return nomes
    .map((titulo) => ({ titulo, tarefas: grupos.get(titulo)! }))
    .filter((g) => g.tarefas.length);
}

/** "hoje", "amanhã", "ontem", "sex", "20 dez", "20 dez 2027" (+ hora). */
export function rotuloPrazo(prazo: string | null, hora: string | null, hoje: string): string {
  if (!prazo) return "";
  const dif = Math.round(
    (Date.parse(`${prazo}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000,
  );
  const [a, m, d] = prazo.split("-").map(Number) as [number, number, number];
  let dia: string;
  if (dif === 0) dia = "hoje";
  else if (dif === 1) dia = "amanhã";
  else if (dif === -1) dia = "ontem";
  else if (dif > 1 && dif < 7) dia = DIAS_CURTOS[diaDaSemana(prazo)]!;
  else dia = `${d} ${MESES[m - 1]}${String(a) !== hoje.slice(0, 4) ? ` ${a}` : ""}`;
  return hora ? `${dia} ${hora}` : dia;
}

/** "Todo dia", "A cada 3 dias", "Seg, qua e sex", "Todo mês no dia 10", "Última sexta do mês"... */
export function descreverRepeticao(r: Repeticao | null): string {
  if (!r) return "Não repete";
  const n = r.aCada;
  let s: string;
  switch (r.tipo) {
    case "diaria":
      s = n === 1 ? "Todo dia" : `A cada ${n} dias`;
      break;
    case "semanal": {
      const dias = [...(r.dias ?? [])].sort().map((d) => DIAS_CURTOS[d]!);
      const lista =
        dias.length > 1 ? `${dias.slice(0, -1).join(", ")} e ${dias[dias.length - 1]}` : dias[0];
      const quando = n === 1 ? "Toda semana" : `A cada ${n} semanas`;
      s = lista ? `${quando} (${lista})` : quando;
      break;
    }
    case "mensal": {
      const quando = n === 1 ? "Todo mês" : `A cada ${n} meses`;
      if (r.semana !== undefined && r.diaSemana !== undefined) {
        const ord = r.semana === -1 ? "última" : `${r.semana}ª`;
        s = `${quando}, ${ord} ${DIAS[r.diaSemana]}`;
      } else s = r.dia ? `${quando} no dia ${r.dia}` : quando;
      break;
    }
    case "anual":
      s = n === 1 ? "Todo ano" : `A cada ${n} anos`;
      break;
  }
  return r.base === "conclusao" ? `${s}, depois de concluída` : s;
}

/** Opções de lembrete (minutos antes; sem hora, conta das 8h do dia). */
export const LEMBRETES: { valor: number; rotulo: string }[] = [
  { valor: 0, rotulo: "Na hora (sem hora: às 8h)" },
  { valor: 10, rotulo: "10 minutos antes" },
  { valor: 30, rotulo: "30 minutos antes" },
  { valor: 60, rotulo: "1 hora antes" },
  { valor: 120, rotulo: "2 horas antes" },
  { valor: 1440, rotulo: "1 dia antes" },
];

export function rotuloLembrete(min: number | null): string {
  if (min === null) return "Sem lembrete";
  return LEMBRETES.find((l) => l.valor === min)?.rotulo ?? `${min} minutos antes`;
}

/** Quando avisar (hora local do aparelho). Sem hora, a referência é 8h do dia. */
export function momentoLembrete(
  t: Pick<Tarefa, "prazo" | "hora" | "lembreteMinutos">,
): Date | null {
  if (!t.prazo || t.lembreteMinutos === null) return null;
  const [a, m, d] = t.prazo.split("-").map(Number) as [number, number, number];
  const [h, min] = (t.hora ?? "08:00").split(":").map(Number) as [number, number];
  return new Date(a, m - 1, d, h, min - t.lembreteMinutos, 0, 0);
}

/** Lembretes para agendar no aparelho: abertas, com lembrete, que são minhas. */
export function lembretesDe(abertas: Tarefa[], membroId: string | undefined) {
  return abertas
    .filter((t) => t.status === "aberta" && eMinha(t, membroId))
    .map((t) => ({ t, quando: momentoLembrete(t) }))
    .filter((x): x is { t: Tarefa; quando: Date } => x.quando !== null)
    .map(({ t, quando }) => ({
      id: t.id,
      quando,
      titulo: t.titulo,
      corpo: t.hora ? `Tarefa às ${t.hora}` : "Tarefa de hoje",
    }));
}

export const CORES_PRIORIDADE = {
  alta: "#ff3b30",
  media: "#ff9500",
  baixa: "#007aff",
  nenhuma: "",
};
export const NOMES_PRIORIDADE = {
  nenhuma: "Nenhuma",
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};
