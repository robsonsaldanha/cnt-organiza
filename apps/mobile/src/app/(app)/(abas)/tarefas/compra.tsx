import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Botao,
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Linha,
  Segmentos,
  Tela,
  Texto,
  useTema,
} from "@organiza/ui";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { CampoData, CampoLinha } from "../../../../componentes/CampoLinha";
import { IconeItem } from "../../../../componentes/tarefas/IconeItem";
import { FolhaItemMercado } from "../../../../componentes/tarefas/FolhaItemMercado";
import { FolhaTarefa } from "../../../../componentes/tarefas/FolhaTarefa";
import { primeiroNome } from "../../../../componentes/tarefas/LinhaTarefa";
import { ErroApi } from "../../../../lib/api";
import { avisar, confirmar, vibrar } from "../../../../lib/dialogo";
import { dataBr, hojeIso, lerData } from "../../../../lib/formato";
import {
  agruparPorCategoria,
  dividirPorCategoria,
  rotuloQuantidade,
} from "../../../../lib/mercadoRegras";
import { mercado, tarefas, type Item, type UnidadeMercado } from "../../../../lib/tarefas";
import { rotuloPrazo } from "../../../../lib/tarefasRegras";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";
import { reagendarLembretesTarefas, useTarefasBase } from "../../../../lib/useTarefasBase";

type Filtro = "todos" | "meus" | "faltam";

/** Pergunta o que fazer com o que não foi pego: levar, concluir sem levar ou cancelar. */
function perguntarLevar(n: number): Promise<"levar" | "nao" | "cancelar"> {
  const msg = `${n} ${n === 1 ? "item não foi pego" : "itens não foram pegos"}.`;
  if (Platform.OS === "web") {
    if (globalThis.confirm?.(`${msg}\n\nLevar para o próximo mercado?`))
      return Promise.resolve("levar");
    return Promise.resolve(
      globalThis.confirm?.("Concluir sem levar os itens?") ? "nao" : "cancelar",
    );
  }
  return new Promise((resolve) =>
    Alert.alert("Concluir mercado", `${msg} Levar para o próximo mercado?`, [
      { text: "Cancelar", style: "cancel", onPress: () => resolve("cancelar") },
      { text: "Não levar", onPress: () => resolve("nao") },
      { text: "Levar", onPress: () => resolve("levar") },
    ]),
  );
}

/** Um mercado: itens por categoria, quem pega cada um, marcar como pego e concluir. */
export default function Compra() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const eu = familia?.membroId;
  const base = useTarefasBase();
  const hoje = hojeIso();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [novo, setNovo] = useState("");
  const [itemAberto, setItemAberto] = useState<Item | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [salvarLista, setSalvarLista] = useState(false);
  const [data, setData] = useState<string | null>(null);
  const [nomeLista, setNomeLista] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const { dados, erro, carregando, recarregando, recarregar } = useDados(async () => {
    const [t, cadastro] = await Promise.all([tarefas.ler(fid, id), mercado.cadastro(fid)]);
    setMarcados({});
    return { t, cadastro };
  }, [fid, id]);

  const t = dados?.t;
  const cad = dados?.cadastro;
  const itens = useMemo(
    () => (t?.itens ?? []).map((i) => ({ ...i, feito: marcados[i.id] ?? i.feito })),
    [t, marcados],
  );
  const visiveis = itens.filter((i) =>
    filtro === "meus"
      ? !i.responsavelId || i.responsavelId === eu
      : filtro === "faltam"
        ? !i.feito
        : true,
  );
  const grupos = cad ? agruparPorCategoria(visiveis, cad.produtos, cad.categorias) : [];
  const pegos = itens.filter((i) => i.feito).length;
  const nome = (m: string | null) =>
    m ? primeiroNome(base.membros.find((x) => x.id === m)?.nome) : "";

  async function marcar(i: Item) {
    const feito = !i.feito;
    setMarcados((m) => ({ ...m, [i.id]: feito }));
    if (feito) vibrar("leve");
    try {
      await tarefas.editarItem(fid, i.id, { feito });
    } catch (e) {
      setMarcados((m) => ({ ...m, [i.id]: !feito }));
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }

  async function adicionar() {
    const texto = novo.trim();
    if (!texto || !t) return;
    setNovo("");
    try {
      await tarefas.novoItem(fid, t.id, { texto });
      await recarregar();
    } catch (e) {
      setNovo(texto);
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }

  async function dividir() {
    if (!t || !cad) return;
    const ok = await confirmar(
      "Dividir por categoria",
      "Cada categoria fica com uma pessoa, equilibrando a quantidade de itens. Quem já foi escolhido para um item pode mudar.",
      "Dividir",
    );
    if (!ok) return;
    setOcupado(true);
    try {
      const pendentes = itens.filter((i) => !i.feito);
      const d = dividirPorCategoria(pendentes, cad.produtos, cad.categorias, t.responsaveis);
      for (const i of pendentes) {
        const quem = d.get(i.id) ?? null;
        if (quem !== i.responsavelId) await tarefas.editarItem(fid, i.id, { responsavelId: quem });
      }
      await recarregar();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function concluir() {
    if (!t) return;
    const faltam = itens.filter((i) => !i.feito).length;
    let levar = false;
    if (faltam) {
      const r = await perguntarLevar(faltam);
      if (r === "cancelar") return;
      levar = r === "levar";
    }
    setOcupado(true);
    try {
      await tarefas.concluir(fid, t.id, levar);
      vibrar("sucesso");
      void reagendarLembretesTarefas(fid, eu);
      router.back();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function reabrir() {
    if (!t) return;
    try {
      await tarefas.reabrir(fid, t.id);
      await recarregar();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }

  async function gravarData() {
    if (!t || data === null) return;
    const prazo = data.trim() ? lerData(data) : null;
    if (data.trim() && !prazo) return avisar("Data inválida", "Use dd/mm/aaaa ou o calendário.");
    setOcupado(true);
    try {
      await tarefas.editar(fid, t.id, prazo ? { prazo } : { prazo: null, hora: null });
      setData(null);
      await recarregar();
      void reagendarLembretesTarefas(fid, eu);
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function gravarLista() {
    if (!t || !nomeLista.trim()) return;
    setOcupado(true);
    try {
      await mercado.criarLista(fid, {
        nome: nomeLista.trim(),
        itens: itens
          .filter((i) => i.produtoId)
          .map((i) => ({
            produtoId: i.produtoId!,
            quantidade: i.quantidade ?? 1,
            unidade: (i.unidade ?? "un") as UnidadeMercado,
          })),
      });
      setSalvarLista(false);
      vibrar("sucesso");
      avisar("Lista salva", `"${nomeLista.trim()}" está em Listas salvas.`);
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  const aberta = t?.status === "aberta";

  return (
    <>
      <Stack.Screen options={{ title: t?.titulo ?? "Mercado" }} />
      <Tela semTopo aoRecarregar={() => void recarregar()} recarregando={recarregando}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : t ? (
          <>
            <Grupo>
              <Linha
                titulo="Quando"
                valor={t.prazo ? rotuloPrazo(t.prazo, t.hora, hoje) : "Sem data"}
                aoTocar={t.podeEditar ? () => setData(t.prazo ? dataBr(t.prazo) : "") : undefined}
                acessibilidade="Mudar a data do mercado"
              />
              <Linha
                titulo="Quem vai"
                aoTocar={t.podeEditar ? () => setEditando(t.id) : undefined}
                valor={
                  t.responsaveis
                    .map((r) => nome(r))
                    .filter(Boolean)
                    .join(", ") || "Ninguém"
                }
              />
              <Linha
                titulo="Pegos"
                valor={`${pegos} de ${itens.length}`}
                corValor={itens.length && pegos === itens.length ? cor.sucesso : undefined}
              />
              {t.podeEditar ? (
                <Linha
                  titulo="Editar nome, data ou quem vai"
                  seta
                  aoTocar={() => setEditando(t.id)}
                />
              ) : null}
            </Grupo>
            {!aberta ? <Faixa texto="Mercado concluído." tom="sucesso" /> : null}

            {t.podeEditar && aberta ? (
              <View style={[estilos.adicionar, { backgroundColor: cor.superficie }]}>
                <Ionicons name="add-circle" size={24} color={cor.primaria} />
                <TextInput
                  value={novo}
                  onChangeText={setNovo}
                  onSubmitEditing={() => void adicionar()}
                  placeholder="Adicionar item (ex.: leite)"
                  placeholderTextColor={cor.textoDesativado}
                  returnKeyType="done"
                  submitBehavior="submit"
                  accessibilityLabel="Adicionar item"
                  style={[estilos.campo, { color: cor.texto }]}
                />
              </View>
            ) : null}

            <View style={{ marginTop: 12 }}>
              <Segmentos<Filtro>
                opcoes={[
                  { valor: "todos", rotulo: "Todos" },
                  { valor: "meus", rotulo: "Só os meus" },
                  { valor: "faltam", rotulo: "Faltam" },
                ]}
                valor={filtro}
                aoMudar={setFiltro}
              />
            </View>

            {grupos.length ? (
              grupos.map((g) => (
                <Grupo
                  key={g.categoria?.id ?? "sem"}
                  titulo={g.categoria?.nome ?? "Sem categoria"}
                  recuoSeparador={88}
                >
                  {g.itens.map((i) => (
                    <Pressable
                      key={i.id}
                      onPress={() => setItemAberto(i)}
                      accessibilityRole="button"
                      accessibilityLabel={i.texto}
                      style={({ pressed }) => [
                        estilos.item,
                        { backgroundColor: pressed ? cor.superficie2 : "transparent" },
                      ]}
                    >
                      <Pressable
                        onPress={() => void marcar(i)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: i.feito }}
                        accessibilityLabel={`Pegar ${i.texto}`}
                        hitSlop={10}
                      >
                        <Ionicons
                          name={i.feito ? "checkmark-circle" : "ellipse-outline"}
                          size={26}
                          color={i.feito ? cor.sucesso : cor.textoDesativado}
                        />
                      </Pressable>
                      <IconeItem
                        nome={i.texto}
                        icone={cad?.produtos.find((p) => p.id === i.produtoId)?.icone}
                        categoria={g.categoria?.nome}
                      />
                      <View style={{ flex: 1 }}>
                        <Texto
                          style={
                            i.feito
                              ? { textDecorationLine: "line-through", color: cor.textoSuave }
                              : undefined
                          }
                        >
                          {i.texto}
                        </Texto>
                        {i.responsavelId ? (
                          <Texto variante="nota" cor="suave">
                            {nome(i.responsavelId)} pega
                          </Texto>
                        ) : null}
                      </View>
                      <Texto cor="suave">{rotuloQuantidade(i.quantidade, i.unidade)}</Texto>
                    </Pressable>
                  ))}
                </Grupo>
              ))
            ) : (
              <Grupo>
                <Linha
                  titulo={
                    itens.length
                      ? "Nada neste filtro."
                      : "Lista vazia. Adicione itens ou escolha do cadastro."
                  }
                  icone="cart-outline"
                />
              </Grupo>
            )}

            {aberta && t.podeEditar ? (
              <Grupo recuoSeparador={58}>
                <Linha
                  icone="albums"
                  corIcone="#ff9500"
                  titulo="Escolher do cadastro"
                  subtitulo="Marque os itens e as quantidades"
                  seta
                  aoTocar={() =>
                    router.push({ pathname: "/tarefas/escolher", params: { tarefaId: t.id } })
                  }
                />
                {t.responsaveis.length > 1 ? (
                  <Linha
                    icone="people"
                    corIcone="#5856d6"
                    titulo="Dividir por categoria"
                    subtitulo="Cada um pega algumas categorias"
                    desativada={ocupado}
                    aoTocar={() => void dividir()}
                  />
                ) : null}
                <Linha
                  icone="bookmark"
                  corIcone="#007aff"
                  titulo="Salvar como lista"
                  desativada={!itens.length}
                  aoTocar={() => {
                    setNomeLista(t.titulo);
                    setSalvarLista(true);
                  }}
                />
              </Grupo>
            ) : null}

            <View style={estilos.acoes}>
              {aberta ? (
                <Botao
                  titulo="Concluir mercado"
                  aoTocar={() => void concluir()}
                  carregando={ocupado}
                  desativado={ocupado}
                  largo
                />
              ) : (
                <Botao titulo="Reabrir" estilo="tingido" aoTocar={() => void reabrir()} largo />
              )}
            </View>
          </>
        ) : null}
      </Tela>

      <FolhaItemMercado
        fid={fid}
        item={itemAberto}
        podeEditar={!!t?.podeEditar}
        membros={base.membros}
        responsaveis={t?.responsaveis ?? []}
        aoFechar={() => setItemAberto(null)}
        aoMudar={() => {
          setItemAberto(null);
          void recarregar();
        }}
      />
      <FolhaTarefa
        fid={fid}
        id={editando}
        base={base}
        aoFechar={() => setEditando(null)}
        aoMudar={() => void recarregar()}
        aoConcluir={async () => {
          setEditando(null);
          await concluir();
        }}
      />
      <Folha
        visivel={salvarLista}
        aoFechar={() => setSalvarLista(false)}
        titulo="Salvar como lista"
        acaoTitulo="Salvar"
        aoAcao={() => void gravarLista()}
        acaoDesativada={ocupado || !nomeLista.trim()}
      >
        <Grupo rodape="Os itens e as quantidades deste mercado viram uma lista para usar de novo.">
          <CampoLinha rotulo="Nome" value={nomeLista} onChangeText={setNomeLista} autoFocus />
        </Grupo>
      </Folha>
      <Folha
        visivel={data !== null}
        aoFechar={() => setData(null)}
        titulo="Quando"
        acaoTitulo="Salvar"
        aoAcao={() => void gravarData()}
        acaoDesativada={ocupado}
      >
        <Grupo rodape="Digite ou toque no calendário. Em branco: sem data.">
          <CampoData rotulo="Data" valor={data ?? ""} aoMudar={setData} />
        </Grupo>
        {data ? (
          <View style={{ marginHorizontal: 16, marginTop: 8 }}>
            <Botao titulo="Tirar a data" estilo="simples" aoTocar={() => setData("")} largo />
          </View>
        ) : null}
      </Folha>
    </>
  );
}

const estilos = StyleSheet.create({
  adicionar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  campo: { flex: 1, fontSize: 17, paddingVertical: 10 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 48,
  },
  acoes: { marginHorizontal: 16, marginTop: 20, marginBottom: 32 },
});
