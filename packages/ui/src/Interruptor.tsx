import { Platform, Switch } from "react-native";
import { useTema } from "./tema";

/** Toggle no visual iOS (verde quando ligado), também no Android e na web. */
export function Interruptor({
  valor,
  aoMudar,
  desativado,
  acessibilidade,
}: {
  valor: boolean;
  aoMudar: (v: boolean) => void;
  desativado?: boolean;
  acessibilidade?: string;
}) {
  const { escuro } = useTema();
  const ligado = escuro ? "#30d158" : "#34c759";
  const desligado = escuro ? "#39393d" : "#e9e9ea";
  return (
    <Switch
      value={valor}
      onValueChange={aoMudar}
      disabled={desativado}
      accessibilityLabel={acessibilidade}
      trackColor={{ true: ligado, false: desligado }}
      thumbColor="#ffffff"
      ios_backgroundColor={desligado}
      {...(Platform.OS === "web" ? { activeThumbColor: "#ffffff" } : {})}
      style={Platform.OS === "android" ? { transform: [{ scale: 1.1 }] } : undefined}
    />
  );
}
