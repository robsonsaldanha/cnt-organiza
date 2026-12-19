import { describe, expect, it } from "vitest";
import {
  dataDoVencimento,
  inicioDoCiclo,
  numeroGeral,
  planejar,
  type RegraCompromisso,
} from "../src/modulos/financas/compromissos-regras.js";

const base: RegraCompromisso = {
  tipo: "recorrente",
  periodicidade: "mensal",
  parcelas: null,
  aoTerminar: "encerrar",
  ciclo: 1,
  inicio: "2027-01-31",
  ancoraNumero: 1,
  gerarDesde: "2027-01-01",
  status: "ativo",
};

describe("regras dos compromissos", () => {
  it("dia 31 cai no último dia dos meses curtos e volta ao 31 depois", () => {
    expect(dataDoVencimento("2027-01-31", "mensal", 2)).toBe("2027-02-28");
    expect(dataDoVencimento("2027-01-31", "mensal", 3)).toBe("2027-03-31");
    expect(dataDoVencimento("2028-02-29", "anual", 2)).toBe("2029-02-28");
  });

  it("uma vez gera um vencimento; parcelado gera todos e nunca renova", () => {
    expect(planejar({ ...base, tipo: "unico" }, "2027-01-01").gerar).toHaveLength(1);
    const p = planejar(
      { ...base, tipo: "parcelado", parcelas: 3, aoTerminar: "renovar" },
      "2027-03-30",
    );
    expect(p.gerar.map((g) => g.vencimento)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(p.renovacoes).toBe(0);
  });

  it("sem prazo gera até 12 meses à frente e completa conforme o tempo passa", () => {
    const jan = planejar(base, "2027-01-10");
    expect(jan.gerar.at(-1)!.vencimento).toBe("2027-12-31");
    const existentes = new Map([[1, jan.gerar.length]]);
    const jun = planejar(base, "2027-06-10", existentes);
    expect(jun.gerar.map((g) => g.numero)).toEqual([13, 14, 15, 16, 17]);
    expect(jun.gerar.at(-1)!.vencimento).toBe("2028-05-31");
  });

  it("com prazo: renova só quando faltam 45 dias para o último vencimento", () => {
    const c = {
      ...base,
      parcelas: 12,
      aoTerminar: "reajustar" as const,
      inicio: "2027-01-10",
    };
    expect(planejar(c, "2027-10-01").renovacoes).toBe(0); // último: 2027-12-10
    const p = planejar(c, "2027-10-27");
    expect(p.renovacoes).toBe(1);
    expect(p.ciclo).toBe(2);
    expect(p.inicioCiclo).toBe("2028-01-10");
    expect(p.gerar.filter((g) => g.ciclo === 2)).toHaveLength(12);
  });

  it("atrasado vários ciclos: renova em sequência, sem pular nem repetir", () => {
    const c = { ...base, parcelas: 6, aoTerminar: "renovar" as const, inicio: "2027-01-10" };
    const p = planejar(c, "2028-08-01");
    expect(p.ciclo).toBe(4);
    const chaves = p.gerar.map((g) => `${g.ciclo}:${g.numero}`);
    expect(new Set(chaves).size).toBe(chaves.length);
    expect(p.gerar.filter((g) => g.ciclo === 3)[0]!.vencimento).toBe("2028-01-10");
  });

  it("encerrado não gera nada; encerrar no fim não renova", () => {
    expect(planejar({ ...base, status: "encerrado" }, "2027-01-01").gerar).toHaveLength(0);
    const p = planejar({ ...base, parcelas: 2, inicio: "2027-01-10" }, "2027-12-01");
    expect(p.renovacoes).toBe(0);
  });

  it("dia 31 não anda depois de renovar (âncora no 1º vencimento)", () => {
    const c = { ...base, parcelas: 6, aoTerminar: "renovar" as const, inicio: "2027-08-31" };
    const p = planejar(c, "2028-01-20");
    expect(p.ciclo).toBe(2);
    expect(p.inicioCiclo).toBe("2028-02-29");
    expect(
      p.gerar
        .filter((g) => g.ciclo === 2)
        .map((g) => g.vencimento)
        .slice(0, 3),
    ).toEqual(["2028-02-29", "2028-03-31", "2028-04-30"]);
  });

  it("não cria vencimentos anteriores à data do cadastro, mas mantém a numeração", () => {
    const parc = {
      ...base,
      tipo: "parcelado" as const,
      parcelas: 12,
      inicio: "2026-01-10",
      gerarDesde: "2026-05-01",
    };
    const p = planejar(parc, "2026-05-01");
    expect(p.gerar[0]).toEqual({ ciclo: 1, numero: 5, vencimento: "2026-05-10" });
    expect(p.gerar).toHaveLength(8);
    const errado = planejar(
      { ...base, inicio: "2016-01-31", gerarDesde: "2026-05-01" },
      "2026-05-01",
    );
    expect(errado.gerar.every((g) => g.vencimento >= "2026-05-01")).toBe(true);
    expect(errado.gerar.length).toBeLessThanOrEqual(13);
    // Uma vez: gera mesmo no passado (é uma conta já vencida que a pessoa quer registrar).
    expect(
      planejar(
        { ...base, tipo: "unico", inicio: "2026-04-01", gerarDesde: "2026-05-01" },
        "2026-05-01",
      ).gerar,
    ).toHaveLength(1);
  });

  it("remarcado: as datas seguem a âncora nova, para frente e para trás", () => {
    // Vencimento 4 passou para o dia 20: os próximos seguem o dia 20.
    expect(dataDoVencimento("2027-04-20", "mensal", 4, 4)).toBe("2027-04-20");
    expect(dataDoVencimento("2027-04-20", "mensal", 6, 4)).toBe("2027-06-20");
    expect(dataDoVencimento("2027-04-20", "mensal", 2, 4)).toBe("2027-02-20");
    // Âncora no dia 31: o dia não "anda" nos meses curtos.
    expect(dataDoVencimento("2027-03-31", "mensal", 4, 3)).toBe("2027-04-30");
    expect(dataDoVencimento("2027-03-31", "mensal", 5, 3)).toBe("2027-05-31");
    expect(dataDoVencimento("2027-06-15", "anual", 3, 2)).toBe("2028-06-15");
  });

  it("numeroGeral conta através dos ciclos; sem prazo é o próprio número", () => {
    expect(numeroGeral(12, 1, 5)).toBe(5);
    expect(numeroGeral(12, 2, 1)).toBe(13);
    expect(numeroGeral(null, 1, 30)).toBe(30);
  });

  it("planejar usa a âncora remarcada para gerar e renovar", () => {
    const c = {
      ...base,
      parcelas: null,
      inicio: "2027-03-20",
      ancoraNumero: 3,
      gerarDesde: "2027-01-01",
    };
    const p = planejar(c, "2027-03-01", new Map([[1, 3]]));
    expect(p.gerar[0]).toEqual({ ciclo: 1, numero: 4, vencimento: "2027-04-20" });
    const prazo = {
      ...base,
      parcelas: 6,
      aoTerminar: "renovar" as const,
      inicio: "2027-04-05",
      ancoraNumero: 4,
    };
    expect(inicioDoCiclo(prazo, 1)).toBe("2027-01-05");
    expect(inicioDoCiclo(prazo, 2)).toBe("2027-07-05");
  });
});
