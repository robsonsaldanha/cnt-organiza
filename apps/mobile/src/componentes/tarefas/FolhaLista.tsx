import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Faixa,
  Folha,
  Grupo,
  Interruptor,
  Linha,
  Segmentos,
  useTema,
  type NomeIcone,
} from "@organiza/ui";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import { tarefas, type Coluna, type Lista } from "../../lib/tarefas";
import { CampoLinha } from "../CampoLinha";

export const CORES_LISTA = [
  "#007aff",
  "#34c759",
  "#ff9500",
  "#ff3b30",
  "#af52de",
  "#ff2d55",
  "#5ac8fa",
  "#a2845e",
  "#8e8e93",
];
export const ICONES_LISTA: NomeIcone[] = [
  "list",
  "home",
  "cart",
  "briefcase",
  "school",
  "heart",
  "airplane",
  "construct",
  "paw",
  "gift",
  "medkit",
  "car",
];

/** Criar ou editar uma lista: nome, cor, ícone, quem vê, visão e colunas do kanban. */
export function FolhaLista({
  fid,
  lista,
  visivel,
  aoFechar,
  aoMudar,
  aoExcluir,
}: {
  fid: string;
  lista: Lista | null;
  visivel: boolean;
  aoFechar: () => void;
  aoMudar: (l?: Lista) => void;
  aoExcluir?: () => void;
}) {
  const { cor } = useTema();
  const [nome, setNome] = useState("");
  const [corLista, setCorLista] = useState(CORES_LISTA[0]!);
  const [icone, setIcone] = useState<NomeIcone>("list");
  const [individual, setIndividual] = useState(false);
  const [visao, setVisao] = useState<Lista["visao"]>("lista");
  const [colunas, setColunas] = useState<Coluna[]>([]);
  const [novaColuna, setNovaColuna] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!visivel) return;
    setNome(lista?.nome ?? "");
    setCorLista(lista?.cor ?? CORES_LISTA[0]!);
    setIcone((lista?.icone as NomeIcone) ?? "list");
    setIndividual(lista?.escopo === "individual");
    setVisao(lista?.visao ?? "lista");
    setColunas(lista?.colunas ?? []);
    setNovaColuna("");
    setErro(null);
  }, [visivel, lista]);

  async function salvar() {
    if (!nome.trim()) return setErro("Dê um nome para a lista.");
    setSalvando(true);
    setErro(null);
    try {
      const d = {
        nome: nome.trim(),
        cor: corLista,
        icone,
        escopo: (individual ? "individual" : "familia") as Lista["escopo"],
        visao,
      };
      const l = lista
        ? await tarefas.editarLista(fid, lista.id, d)
        : await tarefas.criarLista(fid, d);
      aoMudar(l);
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function colunaAcao(fn: () => Promise<unknown>) {
    setErro(null);
    try {
      await fn();
      const atual = (await tarefas.listas(fid)).find((l) => l.id === lista?.id);
      if (atual) setColunas(atual.colunas);
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não deu certo.");
    }
  }

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={lista ? "Editar lista" : "Nova lista"}
      acaoTitulo={salvando ? "..." : "Salvar"}
      aoAcao={() => void salvar()}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha
          rotulo="Nome"
          value={nome}
          onChangeText={setNome}
          placeholder="Ex.: Casa, Mercado, Viagem"
        />
        <Linha
          titulo="Só minha (individual)"
          direita={<Interruptor valor={individual} aoMudar={setIndividual} />}
        />
      </Grupo>
      <Grupo titulo="Cor e ícone">
        <View style={estilos.grade}>
          {CORES_LISTA.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ selected: c === corLista }}
              accessibilityLabel={`Cor ${c}`}
              onPress={() => setCorLista(c)}
              style={[
                estilos.bola,
                { backgroundColor: c, borderColor: c === corLista ? cor.texto : "transparent" },
              ]}
            />
          ))}
        </View>
        <View style={estilos.grade}>
          {ICONES_LISTA.map((i) => (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityState={{ selected: i === icone }}
              accessibilityLabel={`Ícone ${i}`}
              onPress={() => setIcone(i)}
              style={[
                estilos.bola,
                {
                  backgroundColor: i === icone ? corLista : cor.superficie2,
                  borderColor: "transparent",
                },
              ]}
            >
              <Ionicons name={i} size={18} color={i === icone ? "#fff" : cor.textoSuave} />
            </Pressable>
          ))}
        </View>
      </Grupo>
      <Grupo titulo="Ver como" rodape="Kanban mostra colunas; no site dá para arrastar os cartões.">
        <View style={{ paddingVertical: 10 }}>
          <Segmentos<Lista["visao"]>
            opcoes={[
              { valor: "lista", rotulo: "Lista" },
              { valor: "kanban", rotulo: "Kanban" },
            ]}
            valor={visao}
            aoMudar={setVisao}
          />
        </View>
      </Grupo>
      {lista && lista.podeEditar ? (
        <Grupo
          titulo="Colunas do kanban"
          rodape="Mover uma tarefa para uma coluna marcada como concluída conclui a tarefa."
        >
          {colunas.map((c, i) => (
            <View key={c.id} style={estilos.coluna}>
              <Pressable
                disabled={i === 0}
                onPress={() =>
                  void colunaAcao(() => tarefas.editarColuna(fid, c.id, { ordem: i - 1 }))
                }
                accessibilityRole="button"
                accessibilityLabel={`Subir ${c.nome}`}
                hitSlop={6}
              >
                <Ionicons
                  name="arrow-up"
                  size={18}
                  color={i === 0 ? cor.textoDesativado : cor.primaria}
                />
              </Pressable>
              <TextInput
                defaultValue={c.nome}
                onEndEditing={(e) => {
                  const n = e.nativeEvent.text.trim();
                  if (n && n !== c.nome)
                    void colunaAcao(() => tarefas.editarColuna(fid, c.id, { nome: n }));
                }}
                style={[estilos.campoColuna, { color: cor.texto }]}
                accessibilityLabel={`Nome da coluna ${c.nome}`}
              />
              <Pressable
                onPress={() =>
                  void colunaAcao(() =>
                    tarefas.editarColuna(fid, c.id, { concluida: !c.concluida }),
                  )
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: c.concluida }}
                accessibilityLabel="Coluna de concluídas"
                hitSlop={6}
              >
                <Ionicons
                  name={c.concluida ? "checkmark-circle" : "ellipse-outline"}
                  size={22}
                  color={c.concluida ? cor.sucesso : cor.textoDesativado}
                />
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (
                    await confirmar(
                      "Excluir coluna?",
                      `As tarefas de "${c.nome}" vão para a primeira coluna aberta.`,
                      "Excluir",
                      true,
                    )
                  )
                    await colunaAcao(() => tarefas.excluirColuna(fid, c.id));
                }}
                accessibilityRole="button"
                accessibilityLabel={`Excluir ${c.nome}`}
                hitSlop={6}
              >
                <Ionicons name="trash-outline" size={20} color={cor.perigo} />
              </Pressable>
            </View>
          ))}
          <View style={estilos.coluna}>
            <Ionicons name="add" size={20} color={cor.primaria} />
            <TextInput
              value={novaColuna}
              onChangeText={setNovaColuna}
              onSubmitEditing={() => {
                const n = novaColuna.trim();
                if (!n) return;
                setNovaColuna("");
                void colunaAcao(() => tarefas.criarColuna(fid, lista.id, n));
              }}
              submitBehavior="submit"
              placeholder="Nova coluna"
              placeholderTextColor={cor.textoDesativado}
              style={[estilos.campoColuna, { color: cor.texto }]}
              accessibilityLabel="Nova coluna"
            />
          </View>
        </Grupo>
      ) : null}
      {lista && lista.podeEditar && aoExcluir ? (
        <Grupo>
          <Linha
            titulo="Excluir lista"
            destrutiva
            aoTocar={async () => {
              if (
                await confirmar(
                  "Excluir lista?",
                  `"${lista.nome}" e as tarefas dela somem para todos.`,
                  "Excluir",
                  true,
                )
              )
                try {
                  await tarefas.excluirLista(fid, lista.id);
                  aoFechar();
                  aoExcluir();
                } catch (e) {
                  setErro(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
                }
            }}
          />
        </Grupo>
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  grade: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bola: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  coluna: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  campoColuna: { flex: 1, fontSize: 17, paddingVertical: 10 },
});
