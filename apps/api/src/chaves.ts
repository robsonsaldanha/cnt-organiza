import { eq } from "drizzle-orm";
import type { Db } from "./db/cliente.js";
import { familia } from "./db/schema.js";
import { erros } from "./erros.js";
import {
  chaveDoSistema,
  desembrulharChave,
  embrulharChave,
  gerarChave,
} from "./seguranca/cifra.js";

/** Acesso às chaves de cifra: do sistema (dados de usuário) e de cada família (com cache). */
export class Chaves {
  readonly sistema: Buffer;
  private readonly cache = new Map<string, Buffer>();

  constructor(
    private readonly db: Db,
    private readonly mestra: Buffer,
  ) {
    this.sistema = chaveDoSistema(mestra);
  }

  /** Gera a chave de uma família nova; devolve a chave e a versão embrulhada para gravar. */
  nova(familiaId: string): { chave: Buffer; embrulhada: Buffer } {
    const chave = gerarChave();
    return { chave, embrulhada: embrulharChave(this.mestra, chave, familiaId) };
  }

  async daFamilia(familiaId: string): Promise<Buffer> {
    const emCache = this.cache.get(familiaId);
    if (emCache) return emCache;
    const [f] = await this.db
      .select({ chave: familia.chaveCifrada })
      .from(familia)
      .where(eq(familia.id, familiaId));
    if (!f) throw erros.naoEncontrado();
    const chave = desembrulharChave(this.mestra, f.chave, familiaId);
    this.cache.set(familiaId, chave);
    return chave;
  }
}
