import { readFile } from "node:fs/promises";
import { carregarConfig } from "../config.js";
import { criarContexto } from "../contexto.js";
import { eq } from "drizzle-orm";
import { criarDb } from "../db/cliente.js";
import { usuario } from "../db/schema.js";
import { hashEmail } from "../seguranca/cifra.js";
import { importarPlanilha } from "../modulos/financas/importacao.js";

// Uso: node dist/cli/importar-planilha.js <familiaId> <linhas.json> [--gravar]
// Sem --gravar mostra só a prévia (totais, primeiros nomes e categorias; nenhuma linha individual).
// A autoria fica com a conta de suporte (DEV_EMAIL).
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
  const [dev] = await db
    .select({ id: usuario.id })
    .from(usuario)
    .where(eq(usuario.emailHash, hashEmail(config.chaveHmac, config.devEmail)));
  if (!dev) throw new Error("conta de suporte não ativada");
  const p = await importarPlanilha(criarContexto(config, db), {
    familiaId,
    linhas,
    gravar,
    autorId: dev.id,
  });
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
