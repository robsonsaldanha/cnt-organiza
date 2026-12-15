import { describe, expect, it } from "vitest";
import {
  ErroCifra,
  chaveDoSistema,
  cifrar,
  cifrarJson,
  decifrar,
  decifrarJson,
  desembrulharChave,
  embrulharChave,
  gerarChave,
  hashEmail,
} from "../src/seguranca/cifra.js";

describe("cifra", () => {
  const chave = gerarChave();

  it("ida e volta preserva texto com acentos e emoji", () => {
    const texto = "Condomínio de dezembro — R$ 485,98 🏠";
    expect(decifrar(chave, cifrar(chave, texto))).toBe(texto);
  });

  it("dois cifrados do mesmo texto são diferentes", () => {
    expect(cifrar(chave, "igual").equals(cifrar(chave, "igual"))).toBe(false);
  });

  it("decifrar com chave errada lança ErroCifra", () => {
    expect(() => decifrar(gerarChave(), cifrar(chave, "segredo"))).toThrow(ErroCifra);
  });

  it("dado adulterado lança ErroCifra", () => {
    const dado = cifrar(chave, "valor importante");
    const meio = Math.floor(dado.length / 2);
    dado[meio] = (dado[meio] ?? 0) ^ 0xff;
    expect(() => decifrar(chave, dado)).toThrow(ErroCifra);
  });

  it("primeiro byte é a versão 1", () => {
    expect(cifrar(chave, "x")[0]).toBe(1);
  });

  it("embrulhar/desembrulhar devolve a mesma chave", () => {
    const mestra = gerarChave();
    const familia = gerarChave();
    expect(desembrulharChave(mestra, embrulharChave(mestra, familia)).equals(familia)).toBe(true);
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
    expect(decifrarJson(chave, cifrarJson(chave, obj))).toEqual(obj);
  });
});
