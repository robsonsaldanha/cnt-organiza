/**
 * Servidor local para ver o app no navegador sem a VPS: banco de TESTE (esvaziado), família de
 * exemplo e o build web (`apps/mobile/dist`) servido junto com a API.
 * Uso: npx tsx test/apoio/servidor-local.ts   (com o túnel aberto e .env.teste)
 * Entra com admin-a@exemplo.test / senha-forte-123.
 */
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { criarApp } from "../../src/app.js";
import { aplicarMigracoes } from "../../src/db/migrar.js";
import { ambienteDeTeste } from "./app.js";
import { casal } from "./financas.js";

for (const linha of (await readFile(".env.teste", "utf8")).split(/\r?\n/)) {
  const m = linha.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
}

const amb = await ambienteDeTeste();
await aplicarMigracoes(amb.banco.db);
await amb.reiniciar();
const c = await casal(amb);
const lista = (await c.adminApi.post("/tarefas/listas", { nome: "Casa", visao: "kanban" })).json();
for (const corpo of [
  {
    titulo: "Pagar luz",
    prazo: hojeMais(0),
    hora: "09:00",
    prioridade: "alta",
    novasEtiquetas: ["casa"],
  },
  {
    titulo: "Levar o lixo",
    prazo: hojeMais(0),
    repeticao: { tipo: "semanal", aCada: 1, dias: [2, 5], base: "prevista" },
    escopo: "familia",
    lembreteMinutos: 0,
  },
  { titulo: "Ligar pro encanador" },
  {
    titulo: "Comprar presente",
    prazo: hojeMais(3),
    responsaveis: [c.esposa.membroId, c.adminMembroId],
    escopo: "familia",
  },
  {
    titulo: "Mercado",
    tipo: "mercado",
    prazo: hojeMais(1),
    responsaveis: [c.adminMembroId, c.esposa.membroId],
    escopo: "familia",
    itens: [
      { texto: "Leite", quantidade: 6, unidade: "L" },
      { texto: "Pão francês", quantidade: 10 },
      "Banana",
      "Detergente",
      { texto: "Arroz", quantidade: 5, unidade: "kg" },
    ],
  },
  { titulo: "Limpar calhas", listaId: lista.id, itens: ["escada", "luvas"] },
  { titulo: "Trocar lâmpada", listaId: lista.id, prazo: hojeMais(-2) },
])
  await c.adminApi.post("/tarefas", corpo);

function hojeMais(n: number) {
  const d = new Date(Date.now() + n * 86_400_000);
  return d.toISOString().slice(0, 10);
}

const DIST = fileURLToPath(new URL("../../../mobile/dist", import.meta.url));
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
};
const app = criarApp({ ctx: amb.ctx });
app.get("/*", async (req, reply) => {
  if (req.url.startsWith("/api/"))
    return reply.status(404).send({ erro: { codigo: "nao_encontrado" } });
  const caminho = normalize(decodeURIComponent(req.url.split("?")[0]!)).replace(/^([/\\])+/, "");
  for (const tentativa of caminho.includes("..") ? ["index.html"] : [caminho, "index.html"]) {
    try {
      const arquivo = await readFile(join(DIST, tentativa));
      return reply.type(TIPOS[extname(tentativa)] ?? "application/octet-stream").send(arquivo);
    } catch {
      // tenta o próximo
    }
  }
  return reply.status(404).send("não encontrado");
});
await app.listen({ port: 4100, host: "127.0.0.1" });
console.log("PRONTO http://127.0.0.1:4100");
