import Ionicons from "@expo/vector-icons/Ionicons";
import { useTema } from "@organiza/ui";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { ajustar, lerQuantidade, numeroBr } from "../../lib/mercadoRegras";
import type { UnidadeMercado } from "../../lib/tarefas";

/** − [quantidade] +. Toque no número para digitar (aceita vírgula). Zero = tirar. */
export function Quantidade({
  valor,
  unidade,
  aoMudar,
  rotulo,
}: {
  valor: number;
  unidade: UnidadeMercado | null;
  aoMudar: (q: number) => void;
  rotulo: string;
}) {
  const { cor } = useTema();
  const [texto, setTexto] = useState(numeroBr(valor));
  useEffect(() => setTexto(valor ? numeroBr(valor) : ""), [valor]);

  const botao = (sentido: 1 | -1) => (
    <Pressable
      onPress={() => aoMudar(ajustar(valor, sentido, unidade))}
      accessibilityRole="button"
      accessibilityLabel={`${sentido > 0 ? "Mais" : "Menos"} ${rotulo}`}
      hitSlop={6}
      style={({ pressed }) => [
        estilos.botao,
        { backgroundColor: pressed ? cor.superficie2 : cor.fundo },
      ]}
    >
      <Ionicons name={sentido > 0 ? "add" : "remove"} size={18} color={cor.primaria} />
    </Pressable>
  );

  return (
    <View style={estilos.linha}>
      {botao(-1)}
      <TextInput
        value={texto}
        onChangeText={setTexto}
        onBlur={() => {
          const q = lerQuantidade(texto) ?? 0;
          if (q !== valor) aoMudar(q);
          else setTexto(valor ? numeroBr(valor) : "");
        }}
        keyboardType="decimal-pad"
        selectTextOnFocus
        placeholder="0"
        placeholderTextColor={cor.textoDesativado}
        accessibilityLabel={`Quantidade de ${rotulo}`}
        style={[estilos.campo, { color: cor.texto }]}
      />
      {botao(1)}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 4 },
  botao: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  campo: { width: 60, textAlign: "center", fontSize: 17, paddingVertical: 4 },
});
