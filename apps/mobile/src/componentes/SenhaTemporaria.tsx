import Ionicons from "@expo/vector-icons/Ionicons";
import { Texto, useTema } from "@organiza/ui";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { copiar } from "../lib/dialogo";

/** Mostra a senha temporária uma única vez; um toque copia. */
export function SenhaTemporaria({ senha, nome }: { senha: string; nome: string }) {
  const { cor } = useTema();
  const [copiada, setCopiada] = useState(false);
  return (
    <View style={estilos.bloco}>
      <Texto cor="suave" style={{ textAlign: "center" }}>
        Senha temporária de {nome}. Vale 48 horas; no primeiro acesso, a pessoa cria a senha dela.
      </Texto>
      <Pressable
        onPress={async () => {
          await copiar(senha);
          setCopiada(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Copiar senha temporária"
        style={({ pressed }) => [
          estilos.senha,
          { backgroundColor: cor.superficie, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Texto variante="titulo2" style={{ fontFamily: "monospace", letterSpacing: 1 }} selectable>
          {senha}
        </Texto>
        <View style={estilos.copiar}>
          <Ionicons
            name={copiada ? "checkmark-circle" : "copy-outline"}
            size={18}
            color={copiada ? cor.sucesso : cor.primaria}
          />
          <Texto variante="nota" cor={copiada ? "sucesso" : "primaria"}>
            {copiada ? "Copiada" : "Toque para copiar"}
          </Texto>
        </View>
      </Pressable>
      <Texto variante="nota" cor="suave" style={{ textAlign: "center" }}>
        Esta senha não aparece de novo. Se perder, use "Resetar senha".
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 12, padding: 16 },
  senha: { borderRadius: 12, padding: 20, alignItems: "center", gap: 8 },
  copiar: { flexDirection: "row", alignItems: "center", gap: 6 },
});
