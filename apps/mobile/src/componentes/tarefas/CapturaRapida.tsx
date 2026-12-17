import Ionicons from "@expo/vector-icons/Ionicons";
import { interpretarCaptura } from "@organiza/shared/src/tarefas";
import { Texto, useTema } from "@organiza/ui";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { ErroApi } from "../../lib/api";
import { vibrar } from "../../lib/dialogo";
import { hojeIso } from "../../lib/formato";
import type { DadosTarefa, Membro } from "../../lib/tarefas";
import { NOMES_PRIORIDADE, rotuloPrazo } from "../../lib/tarefasRegras";
import { primeiroNome } from "./LinhaTarefa";

/**
 * Uma linha para anotar em 2 segundos: entende "pagar luz amanhã 9h #casa !alta @Samila".
 * Mostra embaixo o que entendeu antes de salvar.
 */
export function CapturaRapida({
  membros,
  aoCriar,
  prazoPadrao,
  dica = "Nova tarefa: pagar luz amanhã 9h #casa",
}: {
  membros: Membro[];
  aoCriar: (d: DadosTarefa) => Promise<void>;
  prazoPadrao?: string;
  dica?: string;
}) {
  const { cor } = useTema();
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const hoje = hojeIso();
  const lido = useMemo(
    () => (texto.trim() ? interpretarCaptura(texto, { hoje, membros }) : null),
    [texto, hoje, membros],
  );

  async function salvar() {
    if (!lido || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      await aoCriar({
        titulo: lido.titulo,
        prazo: lido.prazo ?? prazoPadrao ?? null,
        hora: lido.hora,
        prioridade: lido.prioridade,
        novasEtiquetas: lido.etiquetas,
        responsavelId: lido.responsavelId,
      });
      setTexto("");
      vibrar("sucesso");
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const fichas: string[] = [];
  if (lido) {
    const prazo = lido.prazo ?? prazoPadrao ?? null;
    if (prazo) fichas.push(rotuloPrazo(prazo, lido.hora, hoje));
    if (lido.prioridade !== "nenhuma")
      fichas.push(`!${NOMES_PRIORIDADE[lido.prioridade].toLowerCase()}`);
    for (const e of lido.etiquetas) fichas.push(`#${e}`);
    if (lido.responsavelId)
      fichas.push(`@${primeiroNome(membros.find((m) => m.id === lido.responsavelId)?.nome)}`);
  }

  return (
    <View style={estilos.bloco}>
      <View style={[estilos.caixa, { backgroundColor: cor.superficie }]}>
        <Ionicons name="add-circle" size={24} color={cor.primaria} />
        <TextInput
          value={texto}
          onChangeText={setTexto}
          placeholder={dica}
          placeholderTextColor={cor.textoDesativado}
          selectionColor={cor.primaria}
          onSubmitEditing={() => void salvar()}
          submitBehavior="submit"
          returnKeyType="done"
          style={[estilos.campo, { color: cor.texto }]}
          accessibilityLabel="Nova tarefa"
        />
        {texto.trim() ? (
          <Pressable
            onPress={() => void salvar()}
            disabled={salvando}
            accessibilityRole="button"
            accessibilityLabel="Adicionar tarefa"
            hitSlop={8}
          >
            <Ionicons
              name="arrow-up-circle"
              size={28}
              color={salvando ? cor.textoDesativado : cor.primaria}
            />
          </Pressable>
        ) : null}
      </View>
      {fichas.length ? (
        <View style={estilos.fichas}>
          {fichas.map((f) => (
            <View key={f} style={[estilos.ficha, { backgroundColor: cor.primariaSuave }]}>
              <Texto variante="nota" cor="primaria">
                {f}
              </Texto>
            </View>
          ))}
        </View>
      ) : null}
      {erro ? (
        <Texto variante="nota" cor="perigo" style={{ marginHorizontal: 16, marginTop: 4 }}>
          {erro}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { marginHorizontal: 16, marginTop: 8 },
  caixa: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  campo: { flex: 1, fontSize: 17, paddingVertical: 10 },
  fichas: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  ficha: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
