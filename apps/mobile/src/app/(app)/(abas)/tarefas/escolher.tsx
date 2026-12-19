import Ionicons from "@expo/vector-icons/Ionicons";
import { Carregando, Faixa, Grupo, Linha, Tela, Texto, useTema } from "@organiza/ui";
import { normalizar } from "@organiza/shared/src/tarefas";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Seletor } from "../../../../componentes/Seletor";
import { Quantidade } from "../../../../componentes/tarefas/Quantidade";
import { ErroApi } from "../../../../lib/api";
import { avisar, vibrar } from "../../../../lib/dialogo";
import { agruparPorCategoria } from "../../../../lib/mercadoRegras";
import { mercado, tarefas } from "../../../../lib/tarefas";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

/**
 * Escolher itens do cadastro com quantidade: para um mercado (`tarefaId`) ou para montar uma
 * lista salva (`listaId`). Zero tira o item.
 */
export default function Escolher() {
  const { tarefaId, listaId } = useLocalSearchParams<{ tarefaId?: string; listaId?: string }>();
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [busca, setBusca] = useState("");
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState(false);
  const { dados, erro, carregando, recarregar } = useDados(async () => {
    const [cadastro, t] = await Promise.all([
      mercado.cadastro(fid),
      tarefaId ? tarefas.ler(fid, tarefaId) : Promise.resolve(null),
    ]);
    return { cadastro, t };
  }, [fid, tarefaId]);

  const lista = dados?.cadastro.listas.find((l) => l.id === listaId);
  /** Quantidade de cada produto antes de mexer (o mercado ou a lista salva). */
  const inicial = useMemo(() => {
    const m: Record<string, number> = {};
    if (dados?.t)
      for (const i of dados.t.itens)
        if (i.produtoId && !i.feito) m[i.produtoId] = i.quantidade ?? 1;
    if (lista) for (const i of lista.itens) m[i.produtoId] = i.quantidade;
    return m;
  }, [dados, lista]);
  useEffect(() => {
    if (dados && !pronto) {
      setQtd(inicial);
      setPronto(true);
    }
  }, [dados, inicial, pronto]);

  const cad = dados?.cadastro;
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
  const escolhidos = Object.values(qtd).filter((n) => n > 0).length;

  async function cadastrar() {
    const nome = busca.trim();
    if (!nome) return;
    try {
      const p = await mercado.criarProduto(fid, { nome });
      setQtd((x) => ({ ...x, [p.id]: 1 }));
      setBusca("");
      await recarregar();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }

  async function salvar() {
    if (!cad) return;
    setSalvando(true);
    try {
      const unidadeDe = (id: string) => cad.produtos.find((p) => p.id === id)?.unidade ?? "un";
      if (dados?.t) {
        const t = dados.t;
        for (const [produtoId, n] of Object.entries(qtd)) {
          const atual = t.itens.find((i) => i.produtoId === produtoId && !i.feito);
          if (atual && n <= 0) await tarefas.excluirItem(fid, atual.id);
          else if (atual && n !== (atual.quantidade ?? 1))
            await tarefas.editarItem(fid, atual.id, { quantidade: n });
          else if (!atual && n > 0)
            await tarefas.novoItem(fid, t.id, {
              produtoId,
              quantidade: n,
              unidade: unidadeDe(produtoId),
            });
        }
      } else if (lista) {
        const ordem = new Map(cad.produtos.map((p, i) => [p.id, i]));
        await mercado.editarLista(fid, lista.id, {
          itens: Object.entries(qtd)
            .filter(([, n]) => n > 0)
            .sort(([a], [b]) => (ordem.get(a) ?? 0) - (ordem.get(b) ?? 0))
            .map(([produtoId, quantidade]) => ({
              produtoId,
              quantidade,
              unidade:
                lista.itens.find((i) => i.produtoId === produtoId)?.unidade ?? unidadeDe(produtoId),
            })),
        });
      }
      vibrar("sucesso");
      router.back();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: lista ? lista.nome : "Escolher itens",
          headerRight: () => (
            <Pressable
              onPress={() => void salvar()}
              disabled={salvando || !pronto}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Texto cor={salvando ? "desativado" : "primaria"} style={{ fontWeight: "600" }}>
                Salvar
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
          {escolhidos} {escolhidos === 1 ? "item escolhido" : "itens escolhidos"}. Toque em + para
          pôr; no número para digitar.
        </Texto>
        {dados?.t && cad?.listas.length ? (
          <Grupo>
            <Seletor<string>
              rotulo="Somar uma lista salva"
              valor={null}
              vazio="Escolher"
              aoMudar={(id) => {
                const l = cad.listas.find((x) => x.id === id);
                if (!l) return;
                setQtd((x) => {
                  const n = { ...x };
                  for (const i of l.itens)
                    n[i.produtoId] = Math.max(n[i.produtoId] ?? 0, i.quantidade);
                  return n;
                });
              }}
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
              subtitulo="Entra em Outros; dá para mudar a categoria depois"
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
                const n = qtd[p.id] ?? 0;
                return (
                  <Linha
                    key={p.id}
                    titulo={p.nome}
                    subtitulo={n > 0 && p.unidade !== "un" ? p.unidade : undefined}
                    aoTocar={n > 0 ? undefined : () => setQtd((x) => ({ ...x, [p.id]: 1 }))}
                    direita={
                      n > 0 ? (
                        <Quantidade
                          valor={n}
                          unidade={p.unidade}
                          rotulo={p.nome}
                          aoMudar={(v) => setQtd((x) => ({ ...x, [p.id]: v }))}
                        />
                      ) : (
                        <Ionicons name="add-circle-outline" size={26} color={cor.primaria} />
                      )
                    }
                  />
                );
              })}
            </Grupo>
          ))
        )}
      </Tela>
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
});
