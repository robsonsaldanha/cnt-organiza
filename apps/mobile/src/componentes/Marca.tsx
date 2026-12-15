import { Texto } from "@organiza/ui";
import { Image, StyleSheet, View } from "react-native";

import MARCA from "../../assets/marca.png";

/** Ícone e nome do app nas telas de acesso. */
export function Marca({ subtitulo }: { subtitulo?: string }) {
  return (
    <View style={estilos.marca}>
      <Image source={MARCA} style={estilos.icone} accessibilityIgnoresInvertColors />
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
    marginBottom: 8,
  },
});
