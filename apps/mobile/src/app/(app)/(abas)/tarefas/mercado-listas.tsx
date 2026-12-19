import { Botao, Carregando, Faixa, Folha, Grupo, Linha, Tela } from "@organiza/ui";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { ErroApi } from "../../../../lib/api";
import { confirmar } from "../../../../lib/dialogo";
import { rotuloQuantidade } from "../../../../lib/mercadoRegras";
import { mercado, type ListaSalva } from "../../../../lib/tarefas";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

/** Listas de compras salvas ("Mercado do mês"): ponto de partida de um mercado novo. */
export default function MercadoListas() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const [aberta, setAberta] = useState<ListaSalva | "nova" | null>(null);
  const [nome, setNome] = useState("");
  const [erroFolha, setErroFolha] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => mercado.cadastro(fid),
    [fid],
  );
  const nomeProduto = (id: string) => dados?.produtos.find((p) => p.id === id)?.nome ?? "";

  function abrir(l: ListaSalva | "nova") {
    setNome(l === "nova" ? "" : l.nome);
    setErroFolha(null);
    setAberta(l);
  }

  async function salvar(depois?: "itens") {
    if (!aberta || !nome.trim()) return setErroFolha("Dê um nome para a lista.");
    setSalvando(true);
    try {
      const l =
        aberta === "nova"
          ? await mercado.criarLista(fid, { nome: nome.trim(), itens: [] })
          : await mercado.editarLista(fid, aberta.id, { nome: nome.trim() });
      setAberta(null);
      void recarregar();
      if (depois === "itens" || aberta === "nova")
        router.push({ pathname: "/tarefas/escolher", params: { listaId: l.id } });
    } catch (e) {
      setErroFolha(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!aberta || aberta === "nova") return;
    if (!(await confirmar("Excluir lista", `Excluir "${aberta.nome}"?`, "Excluir", true))) return;
    try {
      await mercado.excluirLista(fid, aberta.id);
      setAberta(null);
      void recarregar();
    } catch (e) {
      setErroFolha(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: "Listas salvas" }} />
      <Tela semTopo aoRecarregar={() => void recarregar()} recarregando={recarregando}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          <Grupo rodape="Ao criar um mercado, escolha uma lista para começar com os itens dela. Num mercado aberto, “Salvar como lista” também cria uma.">
            {[
              ...(dados?.listas ?? []).map((l) => (
                <Linha
                  key={l.id}
                  icone="list"
                  corIcone="#007aff"
                  titulo={l.nome}
                  subtitulo={
                    l.itens
                      .slice(0, 4)
                      .map(
                        (i) =>
                          `${nomeProduto(i.produtoId)} ${rotuloQuantidade(i.quantidade, i.unidade)}`,
                      )
                      .join(", ") + (l.itens.length > 4 ? "…" : "") || "Vazia"
                  }
                  valor={String(l.itens.length)}
                  seta
                  aoTocar={() => abrir(l)}
                />
              )),
              <Linha
                key="nova"
                icone="add"
                corIcone="#8e8e93"
                titulo="Nova lista"
                aoTocar={() => abrir("nova")}
              />,
            ]}
          </Grupo>
        )}
      </Tela>
      <Folha
        visivel={!!aberta}
        aoFechar={() => setAberta(null)}
        titulo={aberta === "nova" ? "Nova lista" : "Lista salva"}
        acaoTitulo={aberta === "nova" ? "Próximo" : "Salvar"}
        aoAcao={() => void salvar()}
        acaoDesativada={salvando}
      >
        {erroFolha ? <Faixa texto={erroFolha} tom="perigo" /> : null}
        <Grupo>
          <CampoLinha
            rotulo="Nome"
            value={nome}
            onChangeText={setNome}
            placeholder="Mercado do mês"
          />
        </Grupo>
        {aberta && aberta !== "nova" ? (
          <>
            <Grupo>
              <Linha
                icone="albums"
                corIcone="#ff9500"
                titulo="Escolher itens e quantidades"
                valor={String(aberta.itens.length)}
                seta
                aoTocar={() => void salvar("itens")}
              />
            </Grupo>
            <View style={{ marginHorizontal: 16, marginTop: 8 }}>
              <Botao titulo="Excluir lista" estilo="perigo" aoTocar={() => void excluir()} largo />
            </View>
          </>
        ) : null}
      </Folha>
    </>
  );
}
