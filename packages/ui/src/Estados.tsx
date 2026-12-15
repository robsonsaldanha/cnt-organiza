import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import type { NomeIcone } from "./Linha";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco, raio } from "./tokens";

export function Carregando() {
  const { cor } = useTema();
  return (
    <View style={estilos.centro} accessibilityLabel="Carregando">
      <ActivityIndicator color={cor.textoSuave} />
    </View>
  );
}

export function Vazio({
  icone,
  titulo,
  texto,
}: {
  icone: NomeIcone;
  titulo: string;
  texto?: string;
}) {
  const { cor } = useTema();
  return (
    <View style={estilos.vazio}>
      <Ionicons name={icone} size={44} color={cor.textoDesativado} />
      <Texto variante="titulo3" style={{ textAlign: "center" }}>
        {titulo}
      </Texto>
      {texto ? (
        <Texto cor="suave" style={{ textAlign: "center" }}>
          {texto}
        </Texto>
      ) : null}
    </View>
  );
}

type Tom = "info" | "alerta" | "perigo" | "sucesso";

/** Faixa de aviso dentro da tela (erro de rede, alerta de limite etc.). */
export function Faixa({ texto, tom = "info" }: { texto: string; tom?: Tom }) {
  const { cor } = useTema();
  const fundo = {
    info: cor.infoSuave,
    alerta: cor.alertaSuave,
    perigo: cor.perigoSuave,
    sucesso: cor.sucessoSuave,
  }[tom];
  const frente = { info: cor.info, alerta: cor.alerta, perigo: cor.perigo, sucesso: cor.sucesso }[
    tom
  ];
  const icone: NomeIcone = {
    info: "information-circle",
    alerta: "warning",
    perigo: "alert-circle",
    sucesso: "checkmark-circle",
  }[tom] as NomeIcone;
  return (
    <View style={[estilos.faixa, { backgroundColor: fundo }]} accessibilityRole="alert">
      <Ionicons name={icone} size={18} color={frente} />
      <Texto variante="subtitulo" style={{ color: frente, flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  centro: { flex: 1, minHeight: 200, alignItems: "center", justifyContent: "center" },
  vazio: {
    alignItems: "center",
    gap: espaco[2],
    paddingVertical: espaco[7],
    paddingHorizontal: espaco[6],
  },
  faixa: {
    flexDirection: "row",
    alignItems: "center",
    gap: espaco[2],
    marginHorizontal: espaco[4],
    marginTop: espaco[3],
    padding: espaco[3],
    borderRadius: raio.gd,
  },
});
