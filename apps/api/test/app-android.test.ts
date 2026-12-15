import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assinarLink } from "../src/modulos/app/rotas.js";
import { ambienteDeTeste } from "./apoio/app.js";

const amb = await ambienteDeTeste();
let pasta: string;

beforeAll(async () => {
  pasta = await mkdtemp(join(tmpdir(), "apk-"));
  amb.ctx.config.apkDir = pasta;
});
afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
  await amb.banco.fechar();
});
beforeEach(() => amb.reiniciar());

async function sessao() {
  await amb.usuarioPronto({ email: "pessoa@teste.local" });
  const { acesso } = (await amb.login("pessoa@teste.local")).json();
  return { authorization: `Bearer ${acesso}` };
}

describe("distribuição do APK", () => {
  it("exige login para ver e pedir link", async () => {
    expect((await amb.app.inject({ method: "GET", url: "/api/app/android" })).statusCode).toBe(401);
    expect(
      (await amb.app.inject({ method: "POST", url: "/api/app/android/link" })).statusCode,
    ).toBe(401);
  });

  it("sem APK publicado: indisponível e sem link", async () => {
    const h = await sessao();
    const r = await amb.app.inject({ method: "GET", url: "/api/app/android", headers: h });
    expect(r.json()).toMatchObject({ disponivel: false });
    expect(
      (await amb.app.inject({ method: "POST", url: "/api/app/android/link", headers: h }))
        .statusCode,
    ).toBe(404);
  });

  it("link assinado baixa o arquivo; link adulterado ou vencido não", async () => {
    await writeFile(join(pasta, "cnt-organiza.apk"), Buffer.from("APK-FALSO"));
    await writeFile(join(pasta, "versao.json"), JSON.stringify({ versao: "0.1.0 (7)" }));
    const h = await sessao();
    expect(
      (await amb.app.inject({ method: "GET", url: "/api/app/android", headers: h })).json(),
    ).toMatchObject({
      disponivel: true,
      versao: "0.1.0 (7)",
      tamanhoBytes: 9,
    });
    const { url } = (
      await amb.app.inject({ method: "POST", url: "/api/app/android/link", headers: h })
    ).json();
    const ok = await amb.app.inject({ method: "GET", url });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers["content-type"]).toBe("application/vnd.android.package-archive");
    expect(ok.body).toBe("APK-FALSO");

    const adulterado = url.slice(0, -3) + "AAA";
    expect((await amb.app.inject({ method: "GET", url: adulterado })).statusCode).toBe(401);

    const vencido = assinarLink(amb.ctx, "qualquer", Date.now() - 1000);
    expect(
      (await amb.app.inject({ method: "GET", url: `/api/app/android/baixar?t=${vencido}` }))
        .statusCode,
    ).toBe(401);
  });

  it("versão pública traz build e mínimo exigido", async () => {
    await writeFile(join(pasta, "cnt-organiza.apk"), "apk");
    await writeFile(
      join(pasta, "versao.json"),
      JSON.stringify({ versao: "0.1.0 (build 7)", build: 7, minimoBuild: 6 }),
    );
    const r = await amb.app.inject({ method: "GET", url: "/api/app/android/versao" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ build: 7, minimoBuild: 6 });
  });
});
