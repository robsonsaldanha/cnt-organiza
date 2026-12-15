#!/usr/bin/env node
// Valida as skills do projeto: name = nome da pasta, prefixo organiza-, description não vazia.
// Uso: node scripts/verificar-skills.mjs [pasta-de-skills]
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export function validarSkill(pasta, nomePasta) {
  const erros = [];
  const arquivo = join(pasta, "SKILL.md");
  if (!existsSync(arquivo)) return ["SKILL.md ausente"];
  const texto = readFileSync(arquivo, "utf8").replace(/\r\n/g, "\n");
  const fm = texto.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) return ["frontmatter ausente"];
  const campo = (c) => fm[1].match(new RegExp(`^${c}:\\s*(.*)$`, "m"))?.[1]?.trim() ?? "";
  const nome = campo("name");
  if (nome !== nomePasta) erros.push(`name "${nome}" difere da pasta "${nomePasta}"`);
  if (!nome.startsWith("organiza-")) erros.push(`name "${nome}" sem prefixo organiza-`);
  if (!campo("description")) erros.push("description vazia");
  return erros;
}

const raiz = resolve(process.argv[2] ?? ".claude/skills");
let validas = 0;
let invalidas = 0;
for (const nome of readdirSync(raiz)) {
  const pasta = join(raiz, nome);
  if (!statSync(pasta).isDirectory()) continue;
  const erros = validarSkill(pasta, nome);
  if (erros.length) {
    invalidas++;
    for (const e of erros) console.error(`${nome}: ${e}`);
  } else validas++;
}
console.log(`${validas} skills válidas${invalidas ? `, ${invalidas} inválidas` : ""}`);
process.exit(invalidas ? 1 : 0);
