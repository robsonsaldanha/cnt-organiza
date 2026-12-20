import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Interruptor,
  Linha,
  Tela,
  Texto,
  useTema,
} from "@organiza/ui";
import { normalizar } from "@organiza/shared/src/tarefas";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Seletor } from "../../../../componentes/Seletor";
import { FolhaProduto } from "../../../../componentes/tarefas/FolhaProduto";
import { IconeItem } from "../../../../componentes/tarefas/IconeItem";
import { Quantidade } from "../../../../componentes/tarefas/Quantidade";
import { ErroApi } from "../../../../lib/api";
import { avisar, vibrar } from "../../../../lib/dialogo";
import { agruparPorCategoria, rotuloQuantidade, UNIDADES } from "../../../../lib/mercadoRegras";
import { mercado, tarefas, type Produto, type UnidadeMercado } from "../../../../lib/tarefas";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Escolha = { quantidade: number; unidade: UnidadeMercado; itemId?: string };

/**
 * Itens do cadastro como chaves liga/desliga, para um mercado (`tarefaId`) ou para montar uma
 * lista salva (`listaId`). Cada mudança é salva na hora. Segurar o item (ou tocar no ícone) edita.
 */
export default function Escolher() {
  const { tarefaId, listaId } = useLocalSearchParams<{ tarefaId?: string; listaId?: string }>();
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [busca, setBusca] = useState("");
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [pronto, setPronto] = useState(false);
  const [editando, setEditando] = useState<Produto | null | undefined>(undefined);
  const [qtdDe, setQtdDe] = useState<Produto | null>(null);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  /** Estado mais recente, para mudanças seguidas e para as gravações em fila. */
  const atual = useRef(escolhas);
  function aplicar(novas: Record<string, Escolha>) {
    atual.current = novas;
    setEscolhas(novas);
  }
  const { dados, erro, carregando, recarregar } = useDados(async () => {
    const [cadastro, t] = await Promise.all([
      mercado.cadastro(fid),
      tarefaId ? tarefas.ler(fid, tarefaId) : Promise.resolve(null),
    ]);
    return { cadastro, t };
  }, [fid, tarefaId]);

  const cad = dados?.cadastro;
  const lista = cad?.listas.find((l) => l.id === listaId);

  // Estado inicial: o que o mercado (itens não pegos) ou a lista salva já têm.
  useEffect(() => {
    if (!dados || pronto) return;
    const m: Record<string, Escolha> = {};
    if (dados.t)
      for (const i of dados.t.itens)
        if (i.produtoId && !i.feito)
          m[i.produtoId] = {
            quantidade: i.quantidade ?? 1,
            unidade: i.unidade ?? "un",
            itemId: i.id,
          };
    if (lista)
      for (const i of lista.itens)
        m[i.produtoId] = { quantidade: i.quantidade, unidade: i.unidade ?? "un" };
    aplicar(m);
    setPronto(true);
  }, [dados, lista, pronto]);

  /** Grava em ordem (uma de cada vez); se falhar, avisa e relê do servidor. */
  function gravar(acao: () => Promise<unknown>) {
    fila.current = fila.current.then(acao).catch(async (e) => {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
      await recarregar();
      setPronto(false); // refaz as escolhas com o que o servidor tem agora
    });
  }

  function salvarLista(novas: Record<string, Escolha>) {
    if (!lista || !cad) return;
    const ordem = new Map(cad.produtos.map((p, i) => [p.id, i]));
    const itens = Object.entries(novas)
      .sort(([a], [b]) => (ordem.get(a) ?? 0) - (ordem.get(b) ?? 0))
      .map(([produtoId, e]) => ({ produtoId, quantidade: e.quantidade, unidade: e.unidade }));
    gravar(() => mercado.editarLista(fid, lista.id, { itens }));
  }

  function ligar(p: Produto, quantidade = 1) {
    const e: Escolha = { quantidade, unidade: p.unidade };
    const novas = { ...atual.current, [p.id]: e };
    aplicar(novas);
    vibrar("leve");
    if (lista) return salvarLista(novas);
    const t = dados?.t;
    if (!t) return;
    gravar(async () => {
      const item = await tarefas.novoItem(fid, t.id, {
        produtoId: p.id,
        quantidade,
        unidade: p.unidade,
      });
      const agora = atual.current[p.id];
      // Desligado antes de a gravação voltar: tira de novo.
      if (!agora) return tarefas.excluirItem(fid, item.id);
      aplicar({ ...atual.current, [p.id]: { ...agora, itemId: item.id } });
      // Quantidade mudada enquanto gravava.
      if (agora.quantidade !== quantidade || agora.unidade !== p.unidade)
        await tarefas.editarItem(fid, item.id, {
          quantidade: agora.quantidade,
          unidade: agora.unidade,
        });
    });
  }

  function desligar(p: Produto) {
    const antes = atual.current[p.id];
    const novas = { ...atual.current };
    delete novas[p.id];
    aplicar(novas);
    vibrar("leve");
    if (lista) return salvarLista(novas);
    if (antes?.itemId) {
      const itemId = antes.itemId;
      gravar(() => tarefas.excluirItem(fid, itemId));
    }
  }

  function mudarQuantidade(p: Produto, mudanca: Partial<Escolha>) {
    const antes = atual.current[p.id];
    if (!antes) return;
    const nova = { ...antes, ...mudanca };
    if (nova.quantidade <= 0) return desligar(p);
    const novas = { ...atual.current, [p.id]: nova };
    aplicar(novas);
    if (lista) return salvarLista(novas);
    gravar(async () => {
      // Sem id ainda: a gravação do ligar acerta a quantidade quando voltar.
      const itemId = atual.current[p.id]?.itemId;
      if (itemId)
        await tarefas.editarItem(fid, itemId, {
          quantidade: nova.quantidade,
          unidade: nova.unidade,
        });
    });
  }

  function somarLista(id: string | null) {
    const l = cad?.listas.find((x) => x.id === id);
    if (!l || !cad) return;
    for (const i of l.itens) {
      const p = cad.produtos.find((x) => x.id === i.produtoId);
      if (!p) continue;
      const ja = atual.current[p.id];
      if (!ja) ligar(p, i.quantidade);
      else if (i.quantidade > ja.quantidade) mudarQuantidade(p, { quantidade: i.quantidade });
    }
  }

  async function cadastrar() {
    const nome = busca.trim();
    if (!nome) return;
    try {
      const p = await mercado.criarProduto(fid, { nome });
      setBusca("");
      await recarregar();
      ligar(p);
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }

  const q = normalizar(busca.trim());
  const produtos = (cad?.produtos ?? []).filter((p) => !q || normalizar(p.nome).includes(q));
  const exato = (cad?.produtos ?? []).some((p) => normalizar(p.nome) === q);
  const grupos = cad
    ? agruparPorCategoria(
        produtos.map((p) => ({ ...p, produtoId: p.id })),
        cad.produtos,
        cad.categorias,
      )
    : [];
  const ligados = Object.keys(escolhas).length;
  const escolhaQtd = qtdDe ? escolhas[qtdDe.id] : undefined;

  return (
    <>
      <Stack.Screen
        options={{
          title: lista ? lista.nome : "Escolher itens",
          headerRight: () => (
            <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={8}>
              <Texto cor="primaria" style={{ fontWeight: "600" }}>
                Pronto
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <View style={[estilos.busca, { backgroundColor: cor.superficie2 }]}>
          <Ionicons name="search" size={18} color={cor.textoSuave} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar ou cadastrar item"
            placeholderTextColor={cor.textoDesativado}
            style={[estilos.campo, { color: cor.texto }]}
            accessibilityLabel="Buscar ou cadastrar item"
            returnKeyType="done"
            onSubmitEditing={() => (!exato && busca.trim() ? void cadastrar() : undefined)}
          />
        </View>
        <Texto variante="nota" cor="suave" style={estilos.resumo}>
          {ligados} {ligados === 1 ? "item ligado" : "itens ligados"}. Ligue o que vai comprar; a
          quantidade aparece ao lado. Segure o item para editar ou excluir.
        </Texto>
        {dados?.t && cad?.listas.length ? (
          <Grupo>
            <Seletor<string>
              rotulo="Somar uma lista salva"
              valor={null}
              vazio="Escolher"
              aoMudar={somarLista}
              opcoes={cad.listas.map((l) => ({
                valor: l.id,
                rotulo: l.nome,
                subtitulo: `${l.itens.length} itens`,
              }))}
            />
          </Grupo>
        ) : null}
        {busca.trim() && !exato ? (
          <Grupo>
            <Linha
              icone="add-circle"
              corIcone={cor.primaria}
              titulo={`Cadastrar "${busca.trim()}"`}
              subtitulo="Já entra ligado; a categoria e o ícone vêm pelo nome"
              aoTocar={() => void cadastrar()}
            />
          </Grupo>
        ) : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          grupos.map((g) => (
            <Grupo key={g.categoria?.id ?? "sem"} titulo={g.categoria?.nome ?? "Sem categoria"}>
              {g.itens.map((p) => {
                const e = escolhas[p.id];
                return (
                  <Linha
                    key={p.id}
                    titulo={p.nome}
                    esquerda={
                      <Pressable
                        onPress={() => setEditando(p)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Editar ${p.nome}`}
                      >
                        <IconeItem nome={p.nome} icone={p.icone} categoria={g.categoria?.nome} />
                      </Pressable>
                    }
                    aoTocar={() => (e ? setQtdDe(p) : ligar(p))}
                    aoSegurar={() => setEditando(p)}
                    acessibilidade={e ? `Quantidade de ${p.nome}` : `Ligar ${p.nome}`}
                    direita={
                      <View style={estilos.direita}>
                        {e ? (
                          <View style={[estilos.chip, { backgroundColor: cor.primaria + "1f" }]}>
                            <Texto variante="nota" cor="primaria" style={{ fontWeight: "600" }}>
                              {rotuloQuantidade(e.quantidade, e.unidade)}
                            </Texto>
                          </View>
                        ) : null}
                        <Interruptor
                          valor={!!e}
                          aoMudar={(v) => (v ? ligar(p) : desligar(p))}
                          acessibilidade={p.nome}
                        />
                      </View>
                    }
                  />
                );
              })}
            </Grupo>
          ))
        )}
        {cad && !cad.produtos.length ? (
          <Texto variante="nota" cor="suave" style={estilos.resumo}>
            Nenhum item cadastrado ainda. Digite acima para cadastrar.
          </Texto>
        ) : null}
      </Tela>
      <Folha
        visivel={!!qtdDe && !!escolhaQtd}
        aoFechar={() => setQtdDe(null)}
        titulo={qtdDe?.nome ?? "Quantidade"}
        acaoTitulo="OK"
        aoAcao={() => setQtdDe(null)}
      >
        {qtdDe && escolhaQtd ? (
          <Grupo rodape="Zero tira o item.">
            <Linha
              titulo="Quantidade"
              direita={
                <Quantidade
                  valor={escolhaQtd.quantidade}
                  unidade={escolhaQtd.unidade}
                  rotulo={qtdDe.nome}
                  aoMudar={(v) => mudarQuantidade(qtdDe, { quantidade: v })}
                />
              }
            />
            <Seletor<UnidadeMercado>
              rotulo="Unidade"
              valor={escolhaQtd.unidade}
              aoMudar={(v) => mudarQuantidade(qtdDe, { unidade: v ?? "un" })}
              opcoes={UNIDADES}
            />
          </Grupo>
        ) : null}
      </Folha>
      <FolhaProduto
        fid={fid}
        produto={editando}
        categorias={cad?.categorias ?? []}
        aoFechar={() => setEditando(undefined)}
        aoMudar={() => void recarregar()}
      />
    </>
  );
}

const estilos = StyleSheet.create({
  busca: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 38,
  },
  campo: { flex: 1, fontSize: 17, paddingVertical: 8 },
  resumo: { marginHorizontal: 32, marginTop: 8 },
  direita: { flexDirection: "row", alignItems: "center", gap: 8 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
});
