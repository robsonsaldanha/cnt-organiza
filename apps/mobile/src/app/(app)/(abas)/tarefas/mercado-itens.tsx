import Ionicons from "@expo/vector-icons/Ionicons";
import { Botao, Carregando, Faixa, Folha, Grupo, Linha, Tela, useTema } from "@organiza/ui";
import { Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { Seletor } from "../../../../componentes/Seletor";
import { ErroApi } from "../../../../lib/api";
import { confirmar } from "../../../../lib/dialogo";
import { agruparPorCategoria, UNIDADES } from "../../../../lib/mercadoRegras";
import {
  mercado,
  type CategoriaMercado,
  type Produto,
  type UnidadeMercado,
} from "../../../../lib/tarefas";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Editando =
  { tipo: "produto"; p: Produto | null } | { tipo: "categoria"; c: CategoriaMercado | null } | null;

/** Cadastro do mercado: itens (nome, categoria, unidade) e categorias. */
export default function MercadoItens() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [editando, setEditando] = useState<Editando>(null);
  const [nome, setNome] = useState("");
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [unidade, setUnidade] = useState<UnidadeMercado>("un");
  const [erroFolha, setErroFolha] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => mercado.cadastro(fid),
    [fid],
  );

  function abrirProduto(p: Produto | null) {
    setNome(p?.nome ?? "");
    setCategoriaId(p?.categoriaId ?? null);
    setUnidade(p?.unidade ?? "un");
    setErroFolha(null);
    setEditando({ tipo: "produto", p });
  }
  function abrirCategoria(c: CategoriaMercado | null) {
    setNome(c?.nome ?? "");
    setErroFolha(null);
    setEditando({ tipo: "categoria", c });
  }

  async function salvar() {
    if (!editando || !nome.trim()) return setErroFolha("Dê um nome.");
    setSalvando(true);
    setErroFolha(null);
    try {
      if (editando.tipo === "produto") {
        const d = { nome: nome.trim(), categoriaId, unidade };
        if (editando.p) await mercado.editarProduto(fid, editando.p.id, d);
        else await mercado.criarProduto(fid, d);
      } else if (editando.c)
        await mercado.editarCategoria(fid, editando.c.id, { nome: nome.trim() });
      else await mercado.criarCategoria(fid, nome.trim());
      setEditando(null);
      void recarregar();
    } catch (e) {
      setErroFolha(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!editando) return;
    const produto = editando.tipo === "produto";
    const alvo = produto ? editando.p : editando.c;
    if (!alvo) return;
    const ok = await confirmar(
      produto ? "Excluir item" : "Excluir categoria",
      produto
        ? `"${alvo.nome}" sai do cadastro e das listas salvas. Mercados já montados não mudam.`
        : `Os itens de "${alvo.nome}" ficam sem categoria.`,
      "Excluir",
      true,
    );
    if (!ok) return;
    try {
      if (produto) await mercado.excluirProduto(fid, alvo.id);
      else await mercado.excluirCategoria(fid, alvo.id);
      setEditando(null);
      void recarregar();
    } catch (e) {
      setErroFolha(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    }
  }

  /** Troca a categoria de lugar com a vizinha (a ordem é a da compra). */
  async function mover(c: CategoriaMercado, sentido: -1 | 1) {
    const ordenadas = [...(dados?.categorias ?? [])].sort((a, b) => a.ordem - b.ordem);
    const i = ordenadas.findIndex((x) => x.id === c.id);
    const vizinha = ordenadas[i + sentido];
    if (!vizinha) return;
    try {
      // Reescreve a ordem de todas (pode haver empate em ordens antigas).
      const nova = [...ordenadas];
      [nova[i], nova[i + sentido]] = [vizinha, c];
      for (const [n, x] of nova.entries())
        if (x.ordem !== n) await mercado.editarCategoria(fid, x.id, { ordem: n });
      void recarregar();
    } catch (e) {
      setErroFolha(e instanceof ErroApi ? e.message : "Não foi possível mover.");
    }
  }

  const grupos = dados
    ? agruparPorCategoria(
        dados.produtos.map((p) => ({ ...p, produtoId: p.id })),
        dados.produtos,
        dados.categorias,
      )
    : [];

  return (
    <>
      <Stack.Screen options={{ title: "Itens e categorias" }} />
      <Tela semTopo aoRecarregar={() => void recarregar()} recarregando={recarregando}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          <>
            <Grupo rodape="Item novo digitado num mercado também entra aqui, em Outros.">
              <Linha
                icone="add"
                corIcone="#8e8e93"
                titulo="Novo item"
                aoTocar={() => abrirProduto(null)}
              />
            </Grupo>
            {grupos.map((g) => (
              <Grupo key={g.categoria?.id ?? "sem"} titulo={g.categoria?.nome ?? "Sem categoria"}>
                {g.itens.map((p) => (
                  <Linha
                    key={p.id}
                    titulo={p.nome}
                    valor={p.unidade === "un" ? undefined : p.unidade}
                    seta
                    aoTocar={() => abrirProduto(p)}
                  />
                ))}
              </Grupo>
            ))}
            <Grupo
              titulo="Categorias"
              rodape="No mercado, os itens aparecem nesta ordem. Use as setas para seguir o caminho da loja."
            >
              {[
                ...[...(dados?.categorias ?? [])]
                  .sort((a, b) => a.ordem - b.ordem)
                  .map((c, n, todas) => (
                    <Linha
                      key={c.id}
                      titulo={c.nome}
                      aoTocar={() => abrirCategoria(c)}
                      direita={
                        <View style={{ flexDirection: "row", gap: 14 }}>
                          {n > 0 ? (
                            <Ionicons
                              name="chevron-up"
                              size={20}
                              color={cor.primaria}
                              accessibilityLabel={`Subir ${c.nome}`}
                              onPress={() => void mover(c, -1)}
                            />
                          ) : null}
                          {n < todas.length - 1 ? (
                            <Ionicons
                              name="chevron-down"
                              size={20}
                              color={cor.primaria}
                              accessibilityLabel={`Descer ${c.nome}`}
                              onPress={() => void mover(c, 1)}
                            />
                          ) : null}
                        </View>
                      }
                    />
                  )),
                <Linha
                  key="nova"
                  icone="add"
                  corIcone="#8e8e93"
                  titulo="Nova categoria"
                  aoTocar={() => abrirCategoria(null)}
                />,
              ]}
            </Grupo>
          </>
        )}
      </Tela>
      <Folha
        visivel={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={
          editando?.tipo === "produto"
            ? editando.p
              ? "Editar item"
              : "Novo item"
            : editando?.c
              ? "Editar categoria"
              : "Nova categoria"
        }
        acaoTitulo="Salvar"
        aoAcao={() => void salvar()}
        acaoDesativada={salvando}
      >
        {erroFolha ? <Faixa texto={erroFolha} tom="perigo" /> : null}
        <Grupo>
          <CampoLinha
            rotulo="Nome"
            value={nome}
            onChangeText={setNome}
            autoFocus={!editando || (editando.tipo === "produto" ? !editando.p : !editando.c)}
          />
          {editando?.tipo === "produto" ? (
            <>
              <Seletor<string>
                rotulo="Categoria"
                valor={categoriaId}
                aoMudar={setCategoriaId}
                opcoes={(dados?.categorias ?? []).map((c) => ({ valor: c.id, rotulo: c.nome }))}
                permitirNenhum="Sem categoria"
                vazio="Sem categoria"
              />
              <Seletor<UnidadeMercado>
                rotulo="Unidade"
                valor={unidade}
                aoMudar={(v) => setUnidade(v ?? "un")}
                opcoes={UNIDADES}
              />
            </>
          ) : null}
        </Grupo>
        {(editando?.tipo === "produto" && editando.p) ||
        (editando?.tipo === "categoria" && editando.c) ? (
          <View style={{ marginHorizontal: 16, marginTop: 8 }}>
            <Botao titulo="Excluir" estilo="perigo" aoTocar={() => void excluir()} largo />
          </View>
        ) : null}
      </Folha>
    </>
  );
}
