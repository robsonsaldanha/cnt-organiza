import type { Leitura } from "@organiza/shared/src/leitores";
import type { NotificacaoCapturada } from "../../modules/leitor-notificacoes/src";

/**
 * Trata um lote da fila: o que não é de banco sai da fila; o que foi enviado sai da fila;
 * o que falhou no envio (sem conexão) fica na fila nativa para a próxima vez.
 */
export async function tratarFila(
  fila: NotificacaoCapturada[],
  ler: (n: NotificacaoCapturada) => Leitura | null,
  mandar: (n: NotificacaoCapturada, l: Leitura) => Promise<void>,
): Promise<{ enviadas: number; tratados: string[]; desconhecidas: NotificacaoCapturada[] }> {
  let enviadas = 0;
  const tratados: string[] = [];
  const desconhecidas: NotificacaoCapturada[] = [];
  for (const n of fila) {
    const leitura = ler(n);
    if (!leitura || leitura.generica) desconhecidas.push(n);
    if (!leitura) {
      if (n.id) tratados.push(n.id);
      continue;
    }
    try {
      await mandar(n, leitura);
      enviadas++;
      if (n.id) tratados.push(n.id);
    } catch {
      // Fica na fila nativa: tenta de novo na próxima abertura ou notificação.
    }
  }
  return { enviadas, tratados, desconhecidas };
}
