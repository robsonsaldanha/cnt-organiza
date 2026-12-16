import { lerNotificacao, NOMES_BANCOS, type Leitura } from "@organiza/shared/src/leitores";
import { leitorNativo, type NotificacaoCapturada } from "../../modules/leitor-notificacoes/src";
import { api } from "./api";
import { tratarFila } from "./fila";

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

let emAndamento: Promise<number> | null = null;

/**
 * Lê a fila nativa, interpreta cada notificação NO APARELHO e envia só o resultado
 * como sugestão (a confirmar). O texto bruto não é enviado. Um item só sai da fila depois
 * de enviado: se o app fechar no meio, nada se perde (a API ignora repetidas em 10 min).
 * Devolve quantas sugestões foram criadas/encontradas.
 */
export function processarPendentes(fid: string): Promise<number> {
  if (!leitorNativo) return Promise.resolve(0);
  // Uma rodada por vez: abertura do app e notificação nova podem chegar juntas.
  emAndamento ??= (async () => {
    try {
      const nativo = leitorNativo!;
      const fila = nativo.lerPendentes();
      const r = await tratarFila(fila, lerNotificacao, (n, l) => enviar(fid, n, l));
      nativo.removerPendentes(r.tratados);
      naoReconhecidas.unshift(...r.desconhecidas.reverse());
      naoReconhecidas.splice(30);
      return r.enviadas;
    } finally {
      emAndamento = null;
    }
  })();
  return emAndamento;
}

/** Ao sair da conta: nada da pessoa fica no aparelho para o próximo usuário. */
export function limparNotificacoesLocais(): void {
  naoReconhecidas.splice(0);
  leitorNativo?.limparPendentes();
}
