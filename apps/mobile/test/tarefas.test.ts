import { describe, expect, it } from "vitest";
import type { Tarefa } from "../src/lib/tarefas";
import {
  descreverRepeticao,
  eMinha,
  gruposPorPrazo,
  lembretesDe,
  momentoLembrete,
  rotuloPrazo,
  visaoEntrada,
  visaoHoje,
  visaoSemana,
} from "../src/lib/tarefasRegras";

const HOJE = "2026-12-17"; // quinta
const t = (id: string, x: Partial<Tarefa> = {}) =>
  ({
    id,
    titulo: id,
    prazo: null,
    hora: null,
    listaId: null,
    tipo: "comum",
    responsaveis: [],
    lembreteMinutos: null,
    status: "aberta",
    ...x,
  }) as Tarefa;

describe("visões", () => {
  const abertas = [
    t("atrasada", { prazo: "2026-12-10" }),
    t("hoje", { prazo: HOJE }),
    t("amanha", { prazo: "2026-12-18", listaId: "L" }),
    t("semana", { prazo: "2026-12-24" }),
    t("depois", { prazo: "2026-12-25" }),
    t("sem", {}),
  ];
  it("hoje = atrasadas + hoje", () => {
    expect(visaoHoje(abertas, HOJE).map((x) => x.id)).toEqual(["atrasada", "hoje"]);
  });
  it("7 dias agrupa amanhã até hoje+7", () => {
    expect(visaoSemana(abertas, HOJE).map((g) => [g.dia, g.tarefas.map((x) => x.id)])).toEqual([
      ["2026-12-18", ["amanha"]],
      ["2026-12-24", ["semana"]],
    ]);
  });
  it("entrada = sem lista", () => {
    expect(visaoEntrada(abertas).map((x) => x.id)).not.toContain("amanha");
  });
  it("grupos por prazo", () => {
    expect(gruposPorPrazo(abertas, HOJE).map((g) => g.titulo)).toEqual([
      "Atrasadas",
      "Hoje",
      "Amanhã",
      "Próximos 7 dias",
      "Depois",
      "Sem data",
    ]);
  });
  it("minha: sou responsável ou ninguém é", () => {
    expect(eMinha(t("a", { responsaveis: ["m1"] }), "m1")).toBe(true);
    expect(eMinha(t("a", { responsaveis: ["m2"] }), "m1")).toBe(false);
    expect(eMinha(t("a"), "m1")).toBe(true);
  });
});

describe("rótulos", () => {
  it("prazo", () => {
    expect(rotuloPrazo(HOJE, "09:00", HOJE)).toBe("hoje 09:00");
    expect(rotuloPrazo("2026-12-18", null, HOJE)).toBe("amanhã");
    expect(rotuloPrazo("2026-12-16", null, HOJE)).toBe("ontem");
    expect(rotuloPrazo("2026-12-21", null, HOJE)).toBe("seg");
    expect(rotuloPrazo("2026-12-31", null, HOJE)).toBe("31 dez");
    expect(rotuloPrazo("2027-01-05", null, HOJE)).toBe("5 jan 2027");
  });
  it("repetição", () => {
    expect(descreverRepeticao(null)).toBe("Não repete");
    expect(descreverRepeticao({ tipo: "diaria", aCada: 1, base: "prevista" })).toBe("Todo dia");
    expect(descreverRepeticao({ tipo: "diaria", aCada: 3, base: "conclusao" })).toBe(
      "A cada 3 dias, depois de concluída",
    );
    expect(
      descreverRepeticao({ tipo: "semanal", aCada: 1, dias: [5, 1, 3], base: "prevista" }),
    ).toBe("Toda semana (seg, qua e sex)");
    expect(
      descreverRepeticao({ tipo: "mensal", aCada: 1, semana: -1, diaSemana: 5, base: "prevista" }),
    ).toBe("Todo mês, última sexta");
    expect(descreverRepeticao({ tipo: "mensal", aCada: 1, dia: 10, base: "prevista" })).toBe(
      "Todo mês no dia 10",
    );
  });
});

describe("lembretes", () => {
  it("sem hora avisa às 8h menos os minutos; sem lembrete não avisa", () => {
    expect(momentoLembrete({ prazo: HOJE, hora: null, lembreteMinutos: 0 })).toEqual(
      new Date(2026, 11, 17, 8, 0),
    );
    expect(momentoLembrete({ prazo: HOJE, hora: "14:30", lembreteMinutos: 30 })).toEqual(
      new Date(2026, 11, 17, 14, 0),
    );
    expect(momentoLembrete({ prazo: HOJE, hora: null, lembreteMinutos: null })).toBeNull();
  });
  it("só as minhas abertas com lembrete", () => {
    const l = lembretesDe(
      [
        t("minha", { prazo: HOJE, lembreteMinutos: 0 }),
        t("dela", { prazo: HOJE, lembreteMinutos: 0, responsaveis: ["m2"] }),
        t("sem", { prazo: HOJE }),
      ],
      "m1",
    );
    expect(l.map((x) => x.id)).toEqual(["minha"]);
  });
});
