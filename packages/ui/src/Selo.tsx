import { StyleSheet, View } from "react-native";
import { Texto } from "./Texto";
import { useTema } from "./tema";

type Tom = "neutro" | "primaria" | "sucesso" | "alerta" | "perigo" | "info";

/** Selo de status (pílula). */
export function Selo({ texto, tom = "neutro" }: { texto: string; tom?: Tom }) {
  const { cor } = useTema();
  const par: Record<Tom, [string, string]> = {
    neutro: [cor.superficie2, cor.textoSuave],
    primaria: [cor.primariaSuave, cor.primaria],
    sucesso: [cor.sucessoSuave, cor.sucesso],
    alerta: [cor.alertaSuave, cor.alerta],
    perigo: [cor.perigoSuave, cor.perigo],
    info: [cor.infoSuave, cor.info],
  };
  const [fundo, frente] = par[tom];
  return (
    <View style={[estilos.selo, { backgroundColor: fundo }]}>
      <Texto variante="legenda" style={{ color: frente, fontWeight: "600" }}>
        {texto}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  selo: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: "flex-start" },
});
