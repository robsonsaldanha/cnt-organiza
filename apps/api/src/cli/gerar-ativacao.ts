import { carregarConfig } from "../config.js";
import { criarContexto } from "../contexto.js";
import { criarDb } from "../db/cliente.js";
import { gerarAtivacao } from "../modulos/dev/ativacao.js";

const config = carregarConfig(process.env);
const { db, fechar } = criarDb(config.databaseUrl);
const codigo = await gerarAtivacao(criarContexto(config, db));
await fechar();
console.log(codigo);
