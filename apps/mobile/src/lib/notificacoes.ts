import { lerNotificacao, NOMES_BANCOS, type Leitura } from "@organiza/shared/src/leitores";
import { leitorNativo, type NotificacaoCapturada } from "../../modules/leitor-notificacoes/src";
import { api } from "./api";

/** Notificações de banco que nenhum leitor entendeu (só nesta sessão, só no aparelho), para o diagnóstico. */
export const naoReconhecidas: NotificacaoCapturada[] = [];

function dataHora(quando: number): string {
  return new Date(quando || Date.now()).toISOString();
}

async function enviar(fid: string, n: NotificacaoCapturada, l: Leitura) {
  await api(`/api/familias/${fid}/sugestoes`, {
    corpo: {
      banco: l.banco,
      tipo: l.tipo ?? "despesa",
      valorCentavos: l.valorCentavos,
      // A API exige um texto; notificação genérica fica com o nome do banco (editável ao confirmar).
      estabelecimento: l.estabelecimento ?? NOMES_BANCOS[l.banco],
      dataHora: dataHora(n.quando),
    },
  });
}

/**
 * Lê a fila nativa, interpreta cada notificação NO APARELHO e envia só o resultado
 * como sugestão (a confirmar). O texto bruto não é enviado.
 * Devolve quantas sugestões foram criadas/encontradas.
 */
export async function processarPendentes(fid: string): Promise<number> {
  if (!leitorNativo) return 0;
  const fila = leitorNativo.retirarPendentes();
  let enviadas = 0;
  const falharam: NotificacaoCapturada[] = [];
  for (const n of fila) {
    const leitura = lerNotificacao(n);
    if (!leitura) {
      naoReconhecidas.unshift(n);
      continue;
    }
    if (leitura.generica) naoReconhecidas.unshift(n);
    try {
      await enviar(fid, n, leitura);
      enviadas++;
    } catch {
      falharam.push(n);
    }
  }
  naoReconhecidas.splice(30);
  // Sem conexão: devolve para a fila nativa na próxima captura não é possível; guardamos para tentar já já.
  pendentesLocais.push(...falharam);
  return enviadas;
}

const pendentesLocais: NotificacaoCapturada[] = [];

/** Reenvia o que falhou por falta de conexão. */
export async function reenviarFalhas(fid: string): Promise<void> {
  const lote = pendentesLocais.splice(0);
  for (const n of lote) {
    const l = lerNotificacao(n);
    if (!l) continue;
    try {
      await enviar(fid, n, l);
    } catch {
      pendentesLocais.push(n);
    }
  }
}
