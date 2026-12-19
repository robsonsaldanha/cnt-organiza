import { describe, expect, it } from "vitest";
import { proximaData, relatorio, type Repeticao } from "../src/modulos/tarefas/regras.js";
import { categoriaSugerida } from "../src/modulos/tarefas/mercado.js";

const r = (x: Partial<Repeticao> & Pick<Repeticao, "tipo">): Repeticao => ({
  aCada: 1,
  base: "prevista",
  ...x,
});

describe("proximaData", () => {
  it("diária e a cada N dias", () => {
    expect(proximaData(r({ tipo: "diaria" }), "2026-12-17", "2026-12-17")).toBe("2026-12-18");
    expect(proximaData(r({ tipo: "diaria", aCada: 3 }), "2026-12-30", "2026-12-30")).toBe(
      "2027-01-02",
    );
  });

  it("pela data prevista: concluída atrasada pula para a próxima depois de hoje", () => {
    expect(proximaData(r({ tipo: "diaria" }), "2026-12-10", "2026-12-17")).toBe("2026-12-18");
    // lixo toda terça, concluído na quinta: próxima terça
    expect(proximaData(r({ tipo: "semanal", dias: [2] }), "2026-12-15", "2026-12-17")).toBe(
      "2026-12-22",
    );
  });

  it("concluída antes do prazo segue a data prevista", () => {
    expect(proximaData(r({ tipo: "semanal", dias: [5] }), "2026-12-18", "2026-12-16")).toBe(
      "2026-12-25",
    );
  });

  it("a partir da conclusão", () => {
    expect(
      proximaData(r({ tipo: "diaria", aCada: 3, base: "conclusao" }), "2026-12-10", "2026-12-17"),
    ).toBe("2026-12-20");
  });

  it("semanal com vários dias (seg, qua, sex) e a cada 2 semanas", () => {
    const sqs = r({ tipo: "semanal", dias: [1, 3, 5] });
    expect(proximaData(sqs, "2026-12-14", "2026-12-14")).toBe("2026-12-16");
    expect(proximaData(sqs, "2026-12-16", "2026-12-16")).toBe("2026-12-18");
    expect(proximaData(sqs, "2026-12-18", "2026-12-18")).toBe("2026-12-21");
    const quinzenal = r({ tipo: "semanal", aCada: 2, dias: [1, 5] });
    expect(proximaData(quinzenal, "2026-12-14", "2026-12-14")).toBe("2026-12-18");
    expect(proximaData(quinzenal, "2026-12-18", "2026-12-18")).toBe("2026-12-28");
    expect(proximaData(r({ tipo: "semanal" }), "2026-12-17", "2026-12-17")).toBe("2026-12-24");
  });

  it("mensal no dia 31 respeita meses curtos e volta ao 31", () => {
    const m = r({ tipo: "mensal", dia: 31 });
    expect(proximaData(m, "2027-01-31", "2027-01-31")).toBe("2027-02-28");
    expect(proximaData(m, "2027-02-28", "2027-02-28")).toBe("2027-03-31");
    expect(proximaData(r({ tipo: "mensal" }), "2027-01-15", "2027-01-15")).toBe("2027-02-15");
    expect(proximaData(r({ tipo: "mensal", aCada: 3, dia: 5 }), "2027-01-05", "2027-01-05")).toBe(
      "2027-04-05",
    );
  });

  it("mensal na última sexta e na 2ª segunda", () => {
    const ultimaSexta = r({ tipo: "mensal", semana: -1, diaSemana: 5 });
    expect(proximaData(ultimaSexta, "2026-12-25", "2026-12-25")).toBe("2027-01-29");
    const segundaSegunda = r({ tipo: "mensal", semana: 2, diaSemana: 1 });
    expect(proximaData(segundaSegunda, "2026-12-14", "2026-12-14")).toBe("2027-01-11");
  });

  it("anual com 29/02", () => {
    const a = r({ tipo: "anual", dia: 29 });
    expect(proximaData(a, "2028-02-29", "2028-02-29")).toBe("2029-02-28");
    expect(proximaData(a, "2031-02-28", "2031-02-28")).toBe("2032-02-29");
    expect(proximaData(r({ tipo: "anual" }), "2026-12-17", "2026-12-17")).toBe("2027-12-17");
  });

  it("sem data prevista conta da conclusão", () => {
    expect(proximaData(r({ tipo: "diaria" }), null, "2026-12-17")).toBe("2026-12-18");
  });
});

describe("relatorio", () => {
  const base = {
    titulo: "x",
    listaId: null as string | null,
    etiquetas: [] as string[],
    responsaveis: [] as string[],
    membroId: "m1",
    serieId: null as string | null,
    repete: false,
    prazo: null as string | null,
    concluidaEm: null as string | null,
    concluidaPor: null as string | null,
    atualizadoEm: "2026-12-17",
  };
  const t = (
    x: Partial<typeof base> & { id: string; status: "aberta" | "concluida" | "pulada" },
  ) => ({
    ...base,
    ...x,
  });

  it("conta por semana, pessoa, prazo, lista e etiqueta", () => {
    const rel = relatorio(
      [
        t({
          id: "a",
          status: "concluida",
          prazo: "2026-12-16",
          concluidaEm: "2026-12-15",
          concluidaPor: "m1",
          listaId: "L",
          etiquetas: ["e1"],
        }),
        t({
          id: "b",
          status: "concluida",
          prazo: "2026-12-10",
          concluidaEm: "2026-12-16",
          concluidaPor: "m2",
          listaId: "L",
        }),
        t({ id: "c", status: "concluida", concluidaEm: "2026-12-01", concluidaPor: "m1" }),
        t({
          id: "d",
          status: "aberta",
          listaId: "L",
          etiquetas: ["e1"],
          atualizadoEm: "2026-11-17",
        }),
        t({ id: "e", status: "concluida", concluidaEm: "2026-01-01", concluidaPor: "m1" }),
      ],
      "2026-12-17",
      4,
    );
    expect(rel.porSemana).toEqual([
      { inicio: "2026-11-23", concluidas: 0 },
      { inicio: "2026-11-30", concluidas: 1 },
      { inicio: "2026-12-07", concluidas: 0 },
      { inicio: "2026-12-14", concluidas: 2 },
    ]);
    expect(rel.porPessoa).toEqual([
      { membroId: "m1", concluidas: 2 },
      { membroId: "m2", concluidas: 1 },
    ]);
    expect(rel.prazo).toEqual({ noPrazo: 1, atrasadas: 1, semPrazo: 1 });
    expect(rel.porLista).toEqual([
      { listaId: "L", concluidas: 2, abertas: 1 },
      { listaId: null, concluidas: 1, abertas: 0 },
    ]);
    expect(rel.porEtiqueta).toEqual([{ etiquetaId: "e1", concluidas: 1, abertas: 1 }]);
    expect(rel.paradas).toEqual([{ id: "d", titulo: "x", dias: 30 }]);
  });

  it("sequência das rotinas: no prazo seguidas; atraso ou pulo quebra", () => {
    const s = (
      id: string,
      prazo: string,
      concluidaEm: string | null,
      status: "concluida" | "pulada" | "aberta" = "concluida",
    ) =>
      t({
        id,
        status,
        prazo,
        concluidaEm,
        concluidaPor: "m1",
        serieId: "S",
        repete: true,
        titulo: "Remédio",
      });
    const rel = relatorio(
      [
        s("1", "2026-12-10", "2026-12-10"),
        s("2", "2026-12-11", "2026-12-11"),
        s("3", "2026-12-12", "2026-12-12"),
        s("4", "2026-12-13", null, "pulada"),
        s("5", "2026-12-14", "2026-12-14"),
        s("6", "2026-12-15", "2026-12-16"),
        s("7", "2026-12-16", "2026-12-16"),
        s("8", "2026-12-17", "2026-12-17"),
        s("9", "2026-12-18", null, "aberta"),
      ],
      "2026-12-17",
      4,
    );
    expect(rel.sequencias).toEqual([{ serieId: "S", titulo: "Remédio", atual: 2, melhor: 3 }]);
  });
});

describe("mercado: categoria pelo nome", () => {
  it("acha pela palavra do começo, sem acento, a mais longa primeiro", () => {
    expect(categoriaSugerida("Leite integral")).toBe("Laticínios");
    expect(categoriaSugerida("leite condensado")).toBe("Laticínios");
    expect(categoriaSugerida("Água sanitária")).toBe("Limpeza");
    expect(categoriaSugerida("água com gás")).toBe("Bebidas");
    expect(categoriaSugerida("Pão francês")).toBe("Padaria");
    expect(categoriaSugerida("Bananas")).toBe("Hortifrúti");
    expect(categoriaSugerida("Salsicha")).toBe("Açougue");
    expect(categoriaSugerida("Sal grosso")).toBe("Mercearia");
    expect(categoriaSugerida("Chocolate")).toBe("Mercearia");
    expect(categoriaSugerida("Pilha AA")).toBeNull();
  });
});
