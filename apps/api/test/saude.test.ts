import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ambienteDeTeste } from "./apoio/app.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

describe("saúde", () => {
  it("GET /api/saude responde 200 { ok: true }", async () => {
    const r = await amb.app.inject({ method: "GET", url: "/api/saude" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true });
  });

  it("rota inexistente responde 404 nao_encontrado", async () => {
    const r = await amb.app.inject({ method: "GET", url: "/api/nada" });
    expect(r.statusCode).toBe(404);
    expect(r.json().erro.codigo).toBe("nao_encontrado");
  });
});
