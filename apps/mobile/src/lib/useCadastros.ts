import { useEffect, useState } from "react";
import { financas, type Categoria, type Conta } from "./financas";
import { useSessao } from "./sessao";

type Cadastros = { categorias: Categoria[]; contas: Conta[] };
let cache: { fid: string; dados: Cadastros } | null = null;
const ouvintes = new Set<(c: Cadastros) => void>();

/** Recarrega categorias e contas (após criar/editar em Ajustes). */
export async function recarregarCadastros(fid: string): Promise<Cadastros> {
  const [categorias, contas] = await Promise.all([financas.categorias(fid), financas.contas(fid)]);
  cache = { fid, dados: { categorias, contas } };
  ouvintes.forEach((o) => o(cache!.dados));
  return cache.dados;
}

/** Categorias e contas da família, compartilhadas entre as telas. */
export function useCadastros(): Cadastros {
  const { familia } = useSessao();
  const fid = familia?.id;
  const [dados, setDados] = useState<Cadastros>(
    cache && cache.fid === fid ? cache.dados : { categorias: [], contas: [] },
  );
  useEffect(() => {
    if (!fid) return;
    ouvintes.add(setDados);
    if (!cache || cache.fid !== fid) void recarregarCadastros(fid).catch(() => undefined);
    return () => {
      ouvintes.delete(setDados);
    };
  }, [fid]);
  return dados;
}
