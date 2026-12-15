import { describe, expect, it } from "vitest";
import { versao } from "../src/index.js";

describe("esqueleto", () => {
  it("exporta a versão inicial", () => {
    expect(versao).toBe("0.0.0");
  });
});
