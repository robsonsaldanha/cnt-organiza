import { randomBytes } from "node:crypto";

/** Variáveis de ambiente válidas e fictícias para testes. */
export function envDeTeste(): NodeJS.ProcessEnv {
  return {
    DATABASE_URL:
      process.env.DATABASE_URL_TESTE ?? "mysql://usuario:senha@127.0.0.1:3306/banco_teste",
    CHAVE_MESTRA: randomBytes(32).toString("base64"),
    CHAVE_HMAC: randomBytes(32).toString("base64"),
    JWT_SEGREDO: randomBytes(32).toString("base64"),
    DEV_EMAIL: "dev@exemplo.test",
    PORTA: "4100",
    HOST: "127.0.0.1",
  };
}
