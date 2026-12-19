import { describe, expect, it } from "vitest";
import { interpretarCaptura, PRIORIDADES, prioridadeSchema } from "../src/index.js";

// 2026-12-17 é quinta-feira.
const HOJE = "2026-12-17";
const membros = [
  { id: "m-robson", nome: "Robson Saldanha" },
  { id: "m-samila", nome: "Sâmila" },
];
const ler = (t: string) => interpretarCaptura(t, { hoje: HOJE, membros });

describe("listas de tarefas", () => {
  it("prioridades em ordem", () => {
    expect(PRIORIDADES).toEqual(["nenhuma", "baixa", "media", "alta"]);
    expect(prioridadeSchema.safeParse("urgente").success).toBe(false);
  });
});

describe("captura rápida", () => {
  it("o exemplo do desenho", () => {
    expect(ler("pagar luz amanhã 9h #casa !alta @Samila")).toEqual({
      titulo: "pagar luz",
      prazo: "2026-12-18",
      hora: "09:00",
      prioridade: "alta",
      etiquetas: ["casa"],
      responsaveis: ["m-samila"],
    });
  });

  it("só título cai sem data (caixa de entrada)", () => {
    expect(ler("ligar pro encanador")).toEqual({
      titulo: "ligar pro encanador",
      prazo: null,
      hora: null,
      prioridade: "nenhuma",
      etiquetas: [],
      responsaveis: [],
    });
  });

  it("hoje, amanhã sem acento, depois de amanhã", () => {
    expect(ler("lixo hoje").prazo).toBe("2026-12-17");
    expect(ler("lixo amanha").prazo).toBe("2026-12-18");
    expect(ler("lixo depois de amanhã")).toMatchObject({ titulo: "lixo", prazo: "2026-12-19" });
  });

  it("dias da semana: próxima ocorrência (hoje conta), com ou sem -feira e preposição", () => {
    expect(ler("feira na sexta")).toMatchObject({ titulo: "feira", prazo: "2026-12-18" });
    expect(ler("reunião segunda-feira").prazo).toBe("2026-12-21");
    expect(ler("academia quinta").prazo).toBe("2026-12-17");
    expect(ler("missa domingo").prazo).toBe("2026-12-20");
    expect(ler("faxina sábado").prazo).toBe("2026-12-19");
    expect(ler("faxina sabado").prazo).toBe("2026-12-19");
    expect(ler("dentista terça").prazo).toBe("2026-12-22");
  });

  it("palavras curtas que parecem dia da semana ficam no título", () => {
    expect(ler("ter paciência").titulo).toBe("ter paciência");
    expect(ler("ter paciência").prazo).toBeNull();
  });

  it("dia 20 (vira o mês se já passou) e dia 31 em mês curto", () => {
    expect(ler("aluguel dia 20")).toMatchObject({ titulo: "aluguel", prazo: "2026-12-20" });
    expect(ler("aluguel dia 10").prazo).toBe("2027-01-10");
    expect(interpretarCaptura("x dia 31", { hoje: "2027-02-05" }).prazo).toBe("2027-02-28");
  });

  it("datas 20/12, 05/01 (ano seguinte) e 20/12/2027", () => {
    expect(ler("natal 25/12").prazo).toBe("2026-12-25");
    expect(ler("ir ao banco em 05/01").prazo).toBe("2027-01-05");
    expect(ler("ir ao banco em 05/01").titulo).toBe("ir ao banco");
    expect(ler("prova 20/12/2027").prazo).toBe("2027-12-20");
    expect(ler("prova 20/12/27").prazo).toBe("2027-12-20");
    expect(ler("medida 31/02").prazo).toBeNull();
  });

  it("horas: 9h, 9:30, às 14h, 14h30; só hora vale para hoje", () => {
    expect(ler("remédio 9:30")).toMatchObject({ prazo: HOJE, hora: "09:30", titulo: "remédio" });
    expect(ler("reunião amanhã às 14h")).toMatchObject({ titulo: "reunião", hora: "14:00" });
    expect(ler("reunião 14h30").hora).toBe("14:30");
    expect(ler("tomar 2 comprimidos").hora).toBeNull();
    expect(ler("vale 25h").hora).toBeNull();
  });

  it("em N dias", () => {
    expect(ler("revisar carro em 3 dias")).toMatchObject({
      titulo: "revisar carro",
      prazo: "2026-12-20",
    });
  });

  it("prioridade com e sem acento; várias etiquetas", () => {
    expect(ler("a !media").prioridade).toBe("media");
    expect(ler("a !média").prioridade).toBe("media");
    expect(ler("a !baixa #casa #Mercado").etiquetas).toEqual(["casa", "Mercado"]);
    expect(ler("a !urgente").titulo).toBe("a !urgente");
  });

  it("@nome pelo primeiro nome, sem acento e sem maiúscula; desconhecido fica no título", () => {
    expect(ler("x @robson").responsaveis).toEqual(["m-robson"]);
    expect(ler("x @SAMILA").responsaveis).toEqual(["m-samila"]);
    expect(ler("x @robson @samila @robson").responsaveis).toEqual(["m-robson", "m-samila"]);
    expect(ler("x @joão")).toMatchObject({ titulo: "x @joão", responsaveis: [] });
  });

  it("não deixa o título vazio", () => {
    expect(ler("amanhã 9h").titulo).toBe("amanhã 9h");
  });
});
