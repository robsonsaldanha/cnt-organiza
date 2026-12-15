import { Text, type TextProps, type TextStyle } from "react-native";
import { useTema } from "./tema";
import { tipo } from "./tokens";

export type VarianteTexto = keyof typeof tipo;
type CorTexto =
  "texto" | "suave" | "desativado" | "primaria" | "perigo" | "sucesso" | "alerta" | "contraste";

export function Texto({
  variante = "corpo",
  cor = "texto",
  style,
  ...props
}: TextProps & { variante?: VarianteTexto; cor?: CorTexto }) {
  const { cor: c } = useTema();
  const mapa: Record<CorTexto, string> = {
    texto: c.texto,
    suave: c.textoSuave,
    desativado: c.textoDesativado,
    primaria: c.primaria,
    perigo: c.perigo,
    sucesso: c.sucesso,
    alerta: c.alerta,
    contraste: c.primariaContraste,
  };
  return <Text {...props} style={[tipo[variante] as TextStyle, { color: mapa[cor] }, style]} />;
}
