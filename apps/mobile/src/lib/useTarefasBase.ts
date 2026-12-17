import { useEffect, useState } from "react";
import { agendarLembretes } from "./lembretes";
import { tarefas, type Etiqueta, type Lista, type Membro } from "./tarefas";
import { lembretesDe } from "./tarefasRegras";
import { useSessao } from "./sessao";

export type BaseTarefas = { listas: Lista[]; etiquetas: Etiqueta[]; membros: Membro[] };
const VAZIO: BaseTarefas = { listas: [], etiquetas: [], membros: [] };

let cache: { fid: string; dados: BaseTarefas } | null = null;
const ouvintes = new Set<(b: BaseTarefas) => void>();

/** Recarrega listas, etiquetas e membros (depois de criar/editar). */
export async function recarregarBaseTarefas(fid: string): Promise<BaseTarefas> {
  const [listas, etiquetas, membros] = await Promise.all([
    tarefas.listas(fid),
    tarefas.etiquetas(fid),
    tarefas.membros(fid).catch(() => [] as Membro[]),
  ]);
  cache = { fid, dados: { listas, etiquetas, membros } };
  ouvintes.forEach((o) => o(cache!.dados));
  return cache.dados;
}

/** Listas, etiquetas e membros da família, compartilhados entre as telas de tarefas. */
export function useTarefasBase(): BaseTarefas & { recarregar: () => Promise<void> } {
  const { familia } = useSessao();
  const fid = familia?.id;
  const [dados, setDados] = useState<BaseTarefas>(cache && cache.fid === fid ? cache.dados : VAZIO);
  useEffect(() => {
    if (!fid) return;
    ouvintes.add(setDados);
    if (!cache || cache.fid !== fid) void recarregarBaseTarefas(fid).catch(() => undefined);
    return () => {
      ouvintes.delete(setDados);
    };
  }, [fid]);
  return {
    ...dados,
    recarregar: async () => {
      if (fid) await recarregarBaseTarefas(fid).catch(() => undefined);
    },
  };
}

/**
 * Reagenda no aparelho os lembretes das tarefas abertas que são da pessoa (responsável ou sem
 * responsável). Chamado ao abrir o app e depois de qualquer mudança em tarefas. Na web não faz nada.
 */
export async function reagendarLembretesTarefas(fid: string, membroId: string | undefined) {
  try {
    const abertas = await tarefas.listar(fid, { status: "aberta" });
    await agendarLembretes("tarefas", lembretesDe(abertas, membroId));
  } catch {
    // Sem conexão: fica o que já estava agendado.
  }
}

/** Agenda os lembretes ao entrar na família. */
export function useLembretesTarefas() {
  const { familia } = useSessao();
  useEffect(() => {
    if (familia?.id) void reagendarLembretesTarefas(familia.id, familia.membroId);
  }, [familia?.id, familia?.membroId]);
}
