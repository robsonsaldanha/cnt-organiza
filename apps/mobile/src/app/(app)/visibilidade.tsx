import { Carregando, Faixa, Grupo, Interruptor, Linha, Tela } from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useState } from "react";
import { api, ErroApi } from "../../lib/api";
import { vibrar } from "../../lib/dialogo";
import { useSessao } from "../../lib/sessao";
import { useDados } from "../../lib/useDados";

type Membro = { id: string; nome: string; papel: string };
type Par = { quemVe: string; quemEVisto: string };

/** "A vê B": o admin liga e desliga quem enxerga os gastos individuais de quem. A pessoa vista é avisada. */
export default function Visibilidade() {
  const { familia, ehAdmin } = useSessao();
  const fid = familia?.id ?? "";
  const { dados, erro, carregando, recarregar, setDados } = useDados(async () => {
    const [membros, pares] = await Promise.all([
      api<Membro[]>(`/api/familias/${fid}/membros`),
      api<Par[]>(`/api/familias/${fid}/visibilidade`),
    ]);
    return { membros, pares };
  }, [fid]);
  const [falha, setFalha] = useState<string | null>(null);

  if (!ehAdmin)
    return (
      <Tela titulo="Quem vê quem">
        <Faixa texto="Só o administrador da família vê esta tela." tom="alerta" />
      </Tela>
    );

  const ativo = (a: string, b: string) =>
    !!dados?.pares.some((p) => p.quemVe === a && p.quemEVisto === b);

  async function mudar(a: string, b: string, permitido: boolean) {
    if (!dados) return;
    vibrar();
    setFalha(null);
    const antes = dados.pares;
    setDados({
      ...dados,
      pares: permitido
        ? [...antes, { quemVe: a, quemEVisto: b }]
        : antes.filter((p) => !(p.quemVe === a && p.quemEVisto === b)),
    });
    try {
      await api(`/api/familias/${fid}/visibilidade`, {
        metodo: "PUT",
        corpo: { quemVe: a, quemEVisto: b, permitido },
      });
    } catch (e) {
      setDados({ ...dados, pares: antes });
      setFalha(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    }
  }

  const membros = dados?.membros ?? [];
  return (
    <>
      <Stack.Screen options={{ title: "Quem vê quem" }} />
      <Tela semTopo aoRecarregar={recarregar}>
        <Faixa texto="Gastos da família são de todos. Gastos individuais são privados, a não ser que você libere aqui. A pessoa liberada é avisada no app." />
        {erro || falha ? <Faixa texto={(falha ?? erro)!} tom="perigo" /> : null}
        {carregando ? (
          <Carregando />
        ) : membros.length < 2 ? (
          <Grupo rodape="Cadastre mais alguém em Usuários para configurar.">
            <Linha titulo="Só há uma pessoa na família" />
          </Grupo>
        ) : (
          membros.map((a) => (
            <Grupo key={a.id} titulo={`${a.nome.split(" ")[0]} vê os individuais de`}>
              {membros
                .filter((b) => b.id !== a.id)
                .map((b) => (
                  <Linha
                    key={b.id}
                    titulo={b.nome}
                    direita={
                      <Interruptor
                        valor={ativo(a.id, b.id)}
                        aoMudar={(v) => mudar(a.id, b.id, v)}
                        acessibilidade={`${a.nome} vê ${b.nome}`}
                      />
                    }
                  />
                ))}
            </Grupo>
          ))
        )}
      </Tela>
    </>
  );
}
