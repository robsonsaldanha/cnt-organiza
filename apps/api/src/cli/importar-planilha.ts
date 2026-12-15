import { readFile } from "node:fs/promises";
import { carregarConfig } from "../config.js";
import { criarContexto } from "../contexto.js";
import { criarDb } from "../db/cliente.js";
import { importarPlanilha } from "../modulos/financas/importacao.js";

// Uso: node dist/cli/importar-planilha.js <familiaId> <linhas.json> [--gravar]
// Sem --gravar mostra só a prévia. Valores e nomes não aparecem no log, só totais.
const [familiaId, arquivo] = process.argv.slice(2);
const gravar = process.argv.includes("--gravar");
if (!familiaId || !arquivo) {
  console.error("uso: importar-planilha <familiaId> <linhas.json> [--gravar]");
  process.exit(2);
}
const config = carregarConfig(process.env);
const { db, fechar } = criarDb(config.databaseUrl);
try {
  const { linhas } = JSON.parse(await readFile(arquivo, "utf8")) as { linhas: unknown[] };
  const p = await importarPlanilha(criarContexto(config, db), { familiaId, linhas, gravar });
  const reais = (c: number) =>
    (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  console.log(gravar ? "IMPORTADO" : "PRÉVIA (nada gravado; rode com --gravar para importar)");
  console.log(
    `Linhas: ${p.linhas} (${p.pagas} pagas, ${p.abertas} em aberto, ${p.semValor} sem valor)`,
  );
  console.log(`Período: ${p.periodo.de} a ${p.periodo.ate}`);
  console.log(
    `Total pago: ${reais(p.totalPagoCentavos)} · em aberto: ${reais(p.totalAbertoCentavos)}`,
  );
  console.log(`Pessoas: ${Object.keys(p.pessoas).join(", ")}`);
  console.log(
    `Categorias: ${Object.entries(p.porCategoria)
      .map(([k, v]) => `${k} (${v})`)
      .join(", ")}`,
  );
  if (p.categoriasNovas.length)
    console.log(`Categorias que serão criadas: ${p.categoriasNovas.join(", ")}`);
} catch (e) {
  console.error(`Falhou: ${e instanceof Error ? e.message : "erro"}`);
  process.exitCode = 1;
} finally {
  await fechar();
}
