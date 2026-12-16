import { createCipheriv, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ErroCifra,
  chaveDoSistema,
  cifrar,
  cifrarJson,
  decifrar,
  decifrarJson,
  decifrarLegado,
  desembrulharChave,
  embrulharChave,
  gerarChave,
  hashEmail,
  type Local,
} from "../src/seguranca/cifra.js";

const aqui: Local = { tabela: "lancamento", coluna: "valor_cifrado", id: "linha-1" };

/** Cifrado no formato antigo (v1, sem AAD), como os dados gravados antes da migração. */
function cifrarV1(chave: Buffer, texto: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const corpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), corpo]);
}

describe("cifra", () => {
  const chave = gerarChave();

  it("ida e volta preserva texto com acentos e emoji", () => {
    const texto = "Condomínio de dezembro — R$ 485,98 🏠";
    expect(decifrar(chave, cifrar(chave, texto, aqui), aqui)).toBe(texto);
  });

  it("dois cifrados do mesmo texto são diferentes", () => {
    expect(cifrar(chave, "igual", aqui).equals(cifrar(chave, "igual", aqui))).toBe(false);
  });

  it("decifrar com chave errada lança ErroCifra", () => {
    expect(() => decifrar(gerarChave(), cifrar(chave, "segredo", aqui), aqui)).toThrow(ErroCifra);
  });

  it("dado adulterado lança ErroCifra", () => {
    const dado = cifrar(chave, "valor importante", aqui);
    const meio = Math.floor(dado.length / 2);
    dado[meio] = (dado[meio] ?? 0) ^ 0xff;
    expect(() => decifrar(chave, dado, aqui)).toThrow(ErroCifra);
  });

  it("valor copiado para outra linha, coluna ou tabela não decifra (AAD)", () => {
    const dado = cifrar(chave, "4321", aqui);
    expect(() => decifrar(chave, dado, { ...aqui, id: "linha-2" })).toThrow(ErroCifra);
    expect(() => decifrar(chave, dado, { ...aqui, coluna: "descricao_cifrado" })).toThrow(
      ErroCifra,
    );
    expect(() => decifrar(chave, dado, { ...aqui, tabela: "conta_pagar" })).toThrow(ErroCifra);
  });

  it("primeiro byte é a versão 2; o formato antigo (v1) é recusado fora da migração", () => {
    expect(cifrar(chave, "x", aqui)[0]).toBe(2);
    const antigo = cifrarV1(chave, "antigo");
    expect(() => decifrar(chave, antigo, aqui)).toThrow(ErroCifra);
    expect(decifrarLegado(chave, antigo).toString("utf8")).toBe("antigo");
    expect(() => decifrarLegado(chave, cifrar(chave, "novo", aqui))).toThrow(ErroCifra);
  });

  it("chave de família embrulhada só abre com o id da própria família", () => {
    const mestra = gerarChave();
    const familia = gerarChave();
    const embrulhada = embrulharChave(mestra, familia, "fam-a");
    expect(desembrulharChave(mestra, embrulhada, "fam-a").equals(familia)).toBe(true);
    expect(() => desembrulharChave(mestra, embrulhada, "fam-b")).toThrow(ErroCifra);
    // O embrulho usa uma subchave: a mestra pura não abre.
    expect(() => decifrarLegado(mestra, embrulhada)).toThrow(ErroCifra);
  });

  it("chaveDoSistema é determinística e tem 32 bytes", () => {
    const mestra = gerarChave();
    const a = chaveDoSistema(mestra);
    expect(a.length).toBe(32);
    expect(a.equals(chaveDoSistema(mestra))).toBe(true);
    expect(a.equals(mestra)).toBe(false);
  });

  it("hashEmail ignora caixa e espaços", () => {
    const hmac = gerarChave();
    expect(hashEmail(hmac, " A@B.com ")).toBe(hashEmail(hmac, "a@b.com"));
  });

  it("cifrarJson/decifrarJson preserva objetos", () => {
    const obj = { nome: "Fulano", valor: 10.5, itens: [1, 2] };
    expect(decifrarJson(chave, cifrarJson(chave, obj, aqui), aqui)).toEqual(obj);
  });
});
