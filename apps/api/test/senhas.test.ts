import { describe, expect, it } from "vitest";
import {
  gerarCodigoAtivacao,
  gerarSenhaTemporaria,
  hashSenha,
  hashToken,
  validarSenhaNova,
  verificarSenha,
} from "../src/seguranca/senhas.js";

const ALFABETO = /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789]+$/;

describe("senhas", () => {
  it("hash argon2id verifica a senha certa e recusa a errada", async () => {
    const h = await hashSenha("senha-muito-boa");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verificarSenha(h, "senha-muito-boa")).toBe(true);
    expect(await verificarSenha(h, "senha-errada!!")).toBe(false);
  });

  it("senha temporária tem 12 caracteres só do alfabeto permitido", () => {
    const s = gerarSenhaTemporaria();
    expect(s).toHaveLength(12);
    expect(s).toMatch(ALFABETO);
  });

  it("100 senhas temporárias são todas diferentes", () => {
    expect(new Set(Array.from({ length: 100 }, gerarSenhaTemporaria)).size).toBe(100);
  });

  it("código de ativação tem formato XXXX-XXXX-XXXX do alfabeto", () => {
    const c = gerarCodigoAtivacao();
    expect(c).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
    expect(c.replace(/-/g, "")).toMatch(ALFABETO);
  });

  it("hashToken é determinístico e não devolve o valor", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toContain("abc");
  });

  it("validarSenhaNova recusa 9 caracteres e aceita 10", () => {
    expect(() => validarSenhaNova("123456789")).toThrow();
    expect(() => validarSenhaNova("1234567890")).not.toThrow();
  });
});
