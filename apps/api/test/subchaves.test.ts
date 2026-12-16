import { describe, expect, it } from "vitest";
import { carregarConfig } from "../src/config.js";
import { envDeTeste } from "./apoio/env.js";

describe("subchaves HMAC", () => {
  it("cada uso tem a sua, diferente da chave do e-mail", () => {
    const c = carregarConfig(envDeTeste());
    const todas = [c.chaveHmac, c.hmacs.ip, c.hmacs.linkApk, c.hmacs.sugestao].map((b) =>
      b.toString("hex"),
    );
    expect(new Set(todas).size).toBe(4);
  });
});
