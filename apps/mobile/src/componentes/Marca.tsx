import Ionicons from "@expo/vector-icons/Ionicons";
import { Texto, useTema } from "@organiza/ui";
import { StyleSheet, View } from "react-native";

/** Ícone e nome do app nas telas de acesso. */
export function Marca({ subtitulo }: { subtitulo?: string }) {
  const { cor } = useTema();
  return (
    <View style={estilos.marca}>
      <View style={[estilos.icone, { backgroundColor: cor.primaria }]}>
        <Ionicons name="wallet" size={34} color="#fff" />
      </View>
      <Texto variante="titulo1">CNT Organiza</Texto>
      {subtitulo ? (
        <Texto cor="suave" style={{ textAlign: "center" }}>
          {subtitulo}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  marca: { alignItems: "center", gap: 8, marginBottom: 24 },
  icone: {
    width: 72,
    height: 72,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
});
