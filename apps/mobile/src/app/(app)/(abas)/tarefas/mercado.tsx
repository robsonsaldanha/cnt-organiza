import { Carregando, Faixa, Grupo, Linha, Tela } from "@organiza/ui";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { FolhaNovoMercado } from "../../../../componentes/tarefas/FolhaNovoMercado";
import { primeiroNome } from "../../../../componentes/tarefas/LinhaTarefa";
import { hojeIso } from "../../../../lib/formato";
import { mercado, tarefas } from "../../../../lib/tarefas";
import { rotuloPrazo } from "../../../../lib/tarefasRegras";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";
import { useTarefasBase } from "../../../../lib/useTarefasBase";

/** Mercado: as compras abertas, começar uma nova e o cadastro (itens, categorias, listas). */
export default function Mercado() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const base = useTarefasBase();
  const hoje = hojeIso();
  const [novo, setNovo] = useState(false);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(async () => {
    const [abertas, cadastro] = await Promise.all([
      tarefas.listar(fid, { status: "aberta" }),
      mercado.cadastro(fid),
    ]);
    return { compras: abertas.filter((t) => t.tipo === "mercado"), cadastro };
  }, [fid]);

  const nomes = (ids: string[]) =>
    ids
      .map((r) => primeiroNome(base.membros.find((m) => m.id === r)?.nome))
      .filter(Boolean)
      .join(", ");

  return (
    <>
      <Stack.Screen options={{ title: "Mercado" }} />
      <Tela semTopo aoRecarregar={() => void recarregar()} recarregando={recarregando}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          <>
            <Grupo titulo="Compras" recuoSeparador={58}>
              {[
                ...(dados?.compras ?? []).map((t) => {
                  const pegos = t.itens.filter((i) => i.feito).length;
                  return (
                    <Linha
                      key={t.id}
                      icone="cart"
                      corIcone="#34c759"
                      titulo={t.titulo}
                      subtitulo={[
                        t.prazo ? rotuloPrazo(t.prazo, t.hora, hoje) : "Sem data",
                        nomes(t.responsaveis),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      valor={t.itens.length ? `${pegos}/${t.itens.length}` : undefined}
                      seta
                      aoTocar={() =>
                        router.push({ pathname: "/tarefas/compra", params: { id: t.id } })
                      }
                    />
                  );
                }),
                <Linha
                  key="novo"
                  icone="add"
                  corIcone="#8e8e93"
                  titulo="Novo mercado"
                  aoTocar={() => setNovo(true)}
                />,
              ]}
            </Grupo>
            <Grupo
              titulo="Cadastro"
              rodape="Cadastre os itens uma vez; na hora do mercado é só escolher."
              recuoSeparador={58}
            >
              <Linha
                icone="pricetags"
                corIcone="#ff9500"
                titulo="Itens e categorias"
                valor={String(dados?.cadastro.produtos.length ?? 0)}
                seta
                aoTocar={() => router.push("/tarefas/mercado-itens")}
              />
              <Linha
                icone="list"
                corIcone="#007aff"
                titulo="Listas salvas"
                valor={String(dados?.cadastro.listas.length ?? 0)}
                seta
                aoTocar={() => router.push("/tarefas/mercado-listas")}
              />
            </Grupo>
          </>
        )}
      </Tela>
      <FolhaNovoMercado
        fid={fid}
        visivel={novo}
        membros={base.membros}
        listas={dados?.cadastro.listas ?? []}
        aoFechar={() => setNovo(false)}
        aoCriar={(id) => {
          setNovo(false);
          void recarregar();
          router.push({ pathname: "/tarefas/compra", params: { id } });
        }}
      />
    </>
  );
}
