import Ionicons from "@expo/vector-icons/Ionicons";
import { Texto, useTema } from "@organiza/ui";
import { Pressable, StyleSheet, View } from "react-native";
import { mesAtual, nomeMes, somarMes } from "../lib/formato";

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function SeletorMes({ mes, aoMudar }: { mes: string; aoMudar: (m: string) => void }) {
  const { cor } = useTema();
  return (
    <View style={estilos.linha}>
      <Pressable
        onPress={() => aoMudar(somarMes(mes, -1))}
        hitSlop={12}
        accessibilityLabel="Mês anterior"
      >
        <Ionicons name="chevron-back" size={22} color={cor.primaria} />
      </Pressable>
      <Pressable onPress={() => aoMudar(mesAtual())} accessibilityLabel="Voltar para o mês atual">
        <Texto variante="destaque" style={{ minWidth: 170, textAlign: "center" }}>
          {maiuscula(nomeMes(mes))}
        </Texto>
      </Pressable>
      <Pressable
        onPress={() => aoMudar(somarMes(mes, 1))}
        hitSlop={12}
        accessibilityLabel="Próximo mês"
      >
        <Ionicons name="chevron-forward" size={22} color={cor.primaria} />
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginTop: 4,
  },
});
