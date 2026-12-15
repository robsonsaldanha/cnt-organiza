import { criarApp } from "./app.js";
import { carregarConfig } from "./config.js";

const config = carregarConfig(process.env);
const app = criarApp({ config });
await app.listen({ port: config.porta, host: config.host });
