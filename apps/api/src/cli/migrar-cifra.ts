import { carregarConfig } from "../config.js";
import { criarDb } from "../db/cliente.js";
import { migrarCifra } from "../db/migrar-cifra.js";

/**
 * Migra os dados cifrados para o formato v2 (AAD). Sem `--aplicar`, só confere o que faria.
 * Imprime apenas contagens (nunca dados).
 */
const aplicar = process.argv.includes("--aplicar");
const config = carregarConfig(process.env);
const { db, fechar } = criarDb(config.databaseUrl);
try {
  const r = await migrarCifra(db, config.chaveMestra, { aplicar });
  console.log(
    `${aplicar ? "Migrado" : "Conferência (nada gravado)"}: ${r.familias} famílias, ` +
      `${r.migrados} valores ${aplicar ? "regravados" : "a regravar"}, ${r.jaNoFormatoNovo} já no formato novo.`,
  );
} finally {
  await fechar();
}
