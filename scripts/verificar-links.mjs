#!/usr/bin/env node
// Verifica se todo link relativo em arquivos .md aponta para um arquivo/pasta existente.
// Uso: node scripts/verificar-links.mjs [raiz]
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";

const IGNORAR = new Set(["node_modules", ".git", "_privado", ".superpowers", "dist", ".expo"]);

export function listarMarkdown(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome)) continue;
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...listarMarkdown(caminho));
    else if (nome.endsWith(".md")) saida.push(caminho);
  }
  return saida;
}

export function linksQuebrados(arquivo) {
  const texto = readFileSync(arquivo, "utf8").replace(/```[\s\S]*?```/g, "");
  const quebrados = [];
  for (const [, alvo] of texto.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(alvo) || alvo.startsWith("#")) continue;
    const semAncora = decodeURI(alvo.split("#")[0]);
    if (!existsSync(resolve(dirname(arquivo), semAncora))) quebrados.push(alvo);
  }
  return quebrados;
}

if (
  import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` ||
  process.argv[1].endsWith("verificar-links.mjs")
) {
  const raiz = resolve(process.argv[2] ?? ".");
  let total = 0;
  for (const arquivo of listarMarkdown(raiz)) {
    for (const alvo of linksQuebrados(arquivo)) {
      console.error(`${relative(raiz, arquivo)} → ${alvo}`);
      total++;
    }
  }
  console.log(`${total} links quebrados`);
  process.exit(total ? 1 : 0);
}
