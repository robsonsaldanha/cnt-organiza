import { Texto, useTema } from "@organiza/ui";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";

/** Campo dentro de uma linha de lista agrupada: rótulo à esquerda, texto à direita (padrão iOS). */
export function CampoLinha({ rotulo, ...props }: TextInputProps & { rotulo: string }) {
  const { cor } = useTema();
  return (
    <View style={estilos.linha}>
      <Texto style={estilos.rotulo}>{rotulo}</Texto>
      <TextInput
        placeholderTextColor={cor.textoDesativado}
        selectionColor={cor.primaria}
        {...props}
        style={[estilos.campo, { color: cor.texto }, props.style]}
        accessibilityLabel={rotulo}
      />
    </View>
  );
}

/** Valor em destaque (como o app de Wallet): "R$" pequeno e número grande. */
export function CampoValor({
  valor,
  aoMudar,
  cor: corValor,
  permitirNegativo = false,
}: {
  valor: string;
  aoMudar: (t: string) => void;
  cor?: string;
  /** Saldo inicial pode começar negativo (cheque especial). */
  permitirNegativo?: boolean;
}) {
  const { cor } = useTema();
  return (
    <View style={estilos.valorBloco}>
      <Texto variante="titulo2" cor="suave">
        R$
      </Texto>
      <TextInput
        value={valor}
        onChangeText={(t) => {
          const negativo = permitirNegativo && t.trim().startsWith("-");
          aoMudar((negativo ? "-" : "") + t.replace(/[^\d,]/g, ""));
        }}
        keyboardType="decimal-pad"
        placeholder="0,00"
        placeholderTextColor={cor.textoDesativado}
        selectionColor={cor.primaria}
        accessibilityLabel="Valor"
        style={[estilos.valor, { color: corValor ?? cor.texto }]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rotulo: { width: 110 },
  campo: { flex: 1, fontSize: 17, paddingVertical: 12, textAlign: "right" },
  valorBloco: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 20,
  },
  valor: {
    fontSize: 44,
    fontWeight: "700",
    minWidth: 120,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
});
