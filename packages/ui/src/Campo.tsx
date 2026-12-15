import { forwardRef } from "react";
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from "react-native";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco, raio } from "./tokens";

/** Campo de texto iOS dentro de um cartão, com rótulo acima e erro abaixo. */
export const Campo = forwardRef<
  TextInputInstance,
  TextInputProps & { rotulo?: string; erro?: string; ajuda?: string }
>(function Campo({ rotulo, erro, ajuda, style, ...props }, ref) {
  const { cor } = useTema();
  return (
    <View style={estilos.bloco}>
      {rotulo ? (
        <Texto variante="nota" cor="suave" style={estilos.rotulo}>
          {rotulo}
        </Texto>
      ) : null}
      <TextInput
        ref={ref}
        placeholderTextColor={cor.textoDesativado}
        selectionColor={cor.primaria}
        {...props}
        style={[
          estilos.campo,
          {
            backgroundColor: cor.superficie,
            color: cor.texto,
            borderColor: erro ? cor.perigo : "transparent",
          },
          style,
        ]}
      />
      {erro ? (
        <Texto variante="nota" cor="perigo" style={estilos.rotulo} accessibilityLiveRegion="polite">
          {erro}
        </Texto>
      ) : ajuda ? (
        <Texto variante="nota" cor="suave" style={estilos.rotulo}>
          {ajuda}
        </Texto>
      ) : null}
    </View>
  );
});

const estilos = StyleSheet.create({
  bloco: { gap: 6 },
  rotulo: { marginHorizontal: espaco[4] },
  campo: {
    minHeight: 50,
    borderRadius: raio.gd,
    paddingHorizontal: espaco[4],
    fontSize: 17,
    borderWidth: 1,
  },
});
