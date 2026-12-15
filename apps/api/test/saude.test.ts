import { describe, expect, it } from "vitest";
import { criarApp } from "../src/app.js";
import { carregarConfig } from "../src/config.js";
import { envDeTeste } from "./apoio/env.js";

describe("saúde", () => {
  const app = criarApp({ config: carregarConfig(envDeTeste()) });

  it("GET /api/saude responde 200 { ok: true }", async () => {
    const r = await app.inject({ method: "GET", url: "/api/saude" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true });
  });

  it("rota inexistente responde 404 nao_encontrado", async () => {
    const r = await app.inject({ method: "GET", url: "/api/nada" });
    expect(r.statusCode).toBe(404);
    expect(r.json().erro.codigo).toBe("nao_encontrado");
  });
});
