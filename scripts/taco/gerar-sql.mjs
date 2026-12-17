#!/usr/bin/env node
// Gera os INSERTs da Tabela TACO (4ª ed., NEPA/Unicamp) a partir dos CSVs desta pasta e
// acrescenta ao fim da migração indicada. Uso:
//   node scripts/taco/gerar-sql.mjs apps/api/drizzle/0006_taco.sql
// Fonte dos CSVs e licença: scripts/taco/README.md.
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pasta = dirname(fileURLToPath(import.meta.url));
const destino = process.argv[2];
if (!destino) throw new Error("informe o arquivo da migração");

/** CSV simples (campos entre aspas podem ter vírgula). */
function lerCsv(nome) {
  const linhas = readFileSync(join(pasta, nome), "utf8").trim().split(/\r?\n/);
  const cab = linhas.shift().split(",");
  return linhas.map((l) => {
    const campos = [];
    let atual = "";
    let aspas = false;
    for (const c of l) {
      if (c === '"') aspas = !aspas;
      else if (c === "," && !aspas) {
        campos.push(atual);
        atual = "";
      } else atual += c;
    }
    campos.push(atual);
    return Object.fromEntries(cab.map((k, i) => [k, (campos[i] ?? "").trim()]));
  });
}

const grupos = new Map(lerCsv("categories.csv").map((c) => [c.id, c.name]));
const nutrientes = new Map(lerCsv("nutrients.csv").map((n) => [n.foodId, n]));
const sql = (s) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
const num = (v) => (v === "" || Number.isNaN(Number(v)) ? "NULL" : String(Number(v)));
const busca = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const valores = [];
for (const f of lerCsv("food.csv")) {
  const n = nutrientes.get(f.id);
  if (!n || n.kcal === "") continue; // sem calorias na tabela: não serve para o diário
  valores.push(
    `(${Number(f.id)}, ${sql(grupos.get(f.categoryId) ?? "Outros")}, ${sql(f.name)}, ${sql(busca(f.name))}, ` +
      `${num(n.kcal)}, ${num(n.protein)}, ${num(n.carbohydrates)}, ${num(n.lipids)}, ${num(n.dietaryFiber)}, ${num(n.sodium)})`,
  );
}

let saida = "\n--> statement-breakpoint\n";
for (let i = 0; i < valores.length; i += 100) {
  if (i > 0) saida += "\n--> statement-breakpoint\n";
  saida +=
    "INSERT INTO `alimento_taco` (`id`, `grupo`, `nome`, `nome_busca`, `kcal`, `proteina_g`, `carboidrato_g`, `gordura_g`, `fibra_g`, `sodio_mg`) VALUES\n" +
    valores.slice(i, i + 100).join(",\n") +
    ";";
}
appendFileSync(destino, saida);
console.log(`${valores.length} alimentos acrescentados a ${destino}`);
