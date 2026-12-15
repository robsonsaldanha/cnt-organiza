import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Alert, Platform } from "react-native";

/** Pergunta de confirmação que funciona no Android (Alert) e na web (window.confirm). */
export function confirmar(
  titulo: string,
  mensagem: string,
  acao = "Confirmar",
  destrutiva = false,
): Promise<boolean> {
  if (Platform.OS === "web")
    return Promise.resolve(globalThis.confirm?.(`${titulo}\n\n${mensagem}`) ?? false);
  return new Promise((resolve) =>
    Alert.alert(titulo, mensagem, [
      { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
      { text: acao, style: destrutiva ? "destructive" : "default", onPress: () => resolve(true) },
    ]),
  );
}

export function avisar(titulo: string, mensagem?: string) {
  if (Platform.OS === "web") globalThis.alert?.(mensagem ? `${titulo}\n\n${mensagem}` : titulo);
  else Alert.alert(titulo, mensagem);
}

export async function copiar(texto: string) {
  await Clipboard.setStringAsync(texto);
  vibrar("sucesso");
}

/** Haptics no Android; ignorado na web. */
export function vibrar(tipo: "leve" | "sucesso" | "erro" = "leve") {
  if (Platform.OS === "web") return;
  if (tipo === "leve") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else
    void Haptics.notificationAsync(
      tipo === "sucesso"
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Error,
    );
}
