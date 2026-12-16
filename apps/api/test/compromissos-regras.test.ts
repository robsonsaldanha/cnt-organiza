import { describe, expect, it } from "vitest";
import {
  dataDoVencimento,
  planejar,
  type RegraCompromisso,
} from "../src/modulos/financas/compromissos-regras.js";

const base: RegraCompromisso = {
  tipo: "recorrente",
  periodicidade: "mensal",
  parcelas: null,
  aoTerminar: "encerrar",
  ciclo: 1,
  inicioCiclo: "2027-01-31",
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
      inicioCiclo: "2027-01-10",
    };
    expect(planejar(c, "2027-10-01").renovacoes).toBe(0); // último: 2027-12-10
    const p = planejar(c, "2027-10-27");
    expect(p.renovacoes).toBe(1);
    expect(p.ciclo).toBe(2);
    expect(p.inicioCiclo).toBe("2028-01-10");
    expect(p.gerar.filter((g) => g.ciclo === 2)).toHaveLength(12);
  });

  it("atrasado vários ciclos: renova em sequência, sem pular nem repetir", () => {
    const c = { ...base, parcelas: 6, aoTerminar: "renovar" as const, inicioCiclo: "2027-01-10" };
    const p = planejar(c, "2028-08-01");
    expect(p.ciclo).toBe(4);
    const chaves = p.gerar.map((g) => `${g.ciclo}:${g.numero}`);
    expect(new Set(chaves).size).toBe(chaves.length);
    expect(p.gerar.filter((g) => g.ciclo === 3)[0]!.vencimento).toBe("2028-01-10");
  });

  it("encerrado não gera nada; encerrar no fim não renova", () => {
    expect(planejar({ ...base, status: "encerrado" }, "2027-01-01").gerar).toHaveLength(0);
    const p = planejar({ ...base, parcelas: 2, inicioCiclo: "2027-01-10" }, "2027-12-01");
    expect(p.renovacoes).toBe(0);
  });
});
