import { Botao, Faixa, Folha, Grupo, Linha, Texto, useTema } from "@organiza/ui";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import { iconeSugerido } from "../../lib/mercadoIcones";
import { ICONES_MERCADO } from "../../lib/mercadoIconesCatalogo";
import { UNIDADES } from "../../lib/mercadoRegras";
import {
  mercado,
  type CategoriaMercado,
  type Produto,
  type UnidadeMercado,
} from "../../lib/tarefas";
import { CampoLinha } from "../CampoLinha";
import { Seletor } from "../Seletor";
import { IconeItem } from "./IconeItem";

/**
 * Folha de um item do cadastro do mercado: nome, categoria, unidade, ícone e excluir.
 * `produto === undefined` fecha; `null` cria um novo.
 */
export function FolhaProduto({
  fid,
  produto,
  categorias,
  aoFechar,
  aoMudar,
}: {
  fid: string;
  produto: Produto | null | undefined;
  categorias: CategoriaMercado[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const { cor } = useTema();
  const [nome, setNome] = useState("");
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [unidade, setUnidade] = useState<UnidadeMercado>("un");
  const [icone, setIcone] = useState<string | null>(null);
  const [escolhendoIcone, setEscolhendoIcone] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (produto === undefined) return;
    setNome(produto?.nome ?? "");
    setCategoriaId(produto?.categoriaId ?? null);
    setUnidade(produto?.unidade ?? "un");
    setIcone(produto?.icone ?? null);
    setEscolhendoIcone(false);
    setErro(null);
  }, [produto]);

  const nomeCategoria = categorias.find((c) => c.id === categoriaId)?.nome ?? null;

  async function salvar() {
    if (!nome.trim()) return setErro("Dê um nome.");
    setSalvando(true);
    setErro(null);
    try {
      const d = { nome: nome.trim(), categoriaId, unidade, icone };
      if (produto) await mercado.editarProduto(fid, produto.id, d);
      else await mercado.criarProduto(fid, d);
      aoFechar();
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!produto) return;
    const ok = await confirmar(
      "Excluir item",
      `"${produto.nome}" sai do cadastro e das listas salvas. Mercados já montados não mudam.`,
      "Excluir",
      true,
    );
    if (!ok) return;
    try {
      await mercado.excluirProduto(fid, produto.id);
      aoFechar();
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    }
  }

  const automatico = iconeSugerido(nome) === null ? "pela categoria" : "pelo nome";

  return (
    <Folha
      visivel={produto !== undefined}
      aoFechar={aoFechar}
      titulo={produto ? "Editar item" : "Novo item"}
      acaoTitulo="Salvar"
      aoAcao={() => void salvar()}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha rotulo="Nome" value={nome} onChangeText={setNome} autoFocus={!produto} />
        <Seletor<string>
          rotulo="Categoria"
          valor={categoriaId}
          aoMudar={setCategoriaId}
          opcoes={categorias.map((c) => ({ valor: c.id, rotulo: c.nome }))}
          permitirNenhum="Sem categoria"
          vazio="Sem categoria"
        />
        <Seletor<UnidadeMercado>
          rotulo="Unidade"
          valor={unidade}
          aoMudar={(v) => setUnidade(v ?? "un")}
          opcoes={UNIDADES}
        />
        <Linha
          titulo="Ícone"
          valor={icone ? undefined : `Automático (${automatico})`}
          esquerda={<IconeItem nome={nome} icone={icone} categoria={nomeCategoria} />}
          aoTocar={() => setEscolhendoIcone((x) => !x)}
          seta={false}
          acessibilidade="Escolher ícone"
        />
      </Grupo>
      {escolhendoIcone ? (
        <Grupo titulo="Escolha o ícone">
          <View style={estilos.grade}>
            <Pressable
              onPress={() => {
                setIcone(null);
                setEscolhendoIcone(false);
              }}
              style={[
                estilos.celula,
                estilos.auto,
                { borderColor: icone === null ? cor.primaria : cor.bordaForte },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Ícone automático"
            >
              <Texto variante="legenda" cor="suave">
                Auto
              </Texto>
            </Pressable>
            {ICONES_MERCADO.map((i) => (
              <Pressable
                key={i.chave}
                onPress={() => {
                  setIcone(i.chave);
                  setEscolhendoIcone(false);
                }}
                style={[
                  estilos.celula,
                  {
                    borderColor: icone === i.chave ? cor.primaria : "transparent",
                    backgroundColor: icone === i.chave ? cor.primaria + "1f" : "transparent",
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={i.rotulo}
              >
                <IconeItem chave={i.chave} tamanho={34} />
              </Pressable>
            ))}
          </View>
        </Grupo>
      ) : null}
      {produto ? (
        <View style={{ marginHorizontal: 16, marginTop: 8 }}>
          <Botao titulo="Excluir item" estilo="perigo" aoTocar={() => void excluir()} largo />
        </View>
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  grade: { flexDirection: "row", flexWrap: "wrap", padding: 8, gap: 4 },
  celula: {
    width: 48,
    height: 48,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  auto: { borderStyle: "dashed" },
});
