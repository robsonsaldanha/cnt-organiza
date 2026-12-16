import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export type NotificacaoCapturada = {
  id?: string;
  pacote: string;
  titulo: string;
  texto: string;
  quando: number;
};

type Nativo = {
  temPermissao(): boolean;
  abrirConfiguracao(): void;
  definirPacotes(pacotes: string[]): void;
  pacotes(): string[];
  retirarPendentes(): NotificacaoCapturada[];
  lerPendentes(): NotificacaoCapturada[];
  removerPendentes(ids: string[]): void;
  limparPendentes(): void;
  addListener(evento: "notificacao", fn: (n: NotificacaoCapturada) => void): { remove(): void };
};

function carregar(): Nativo | null {
  if (Platform.OS !== "android") return null;
  return requireOptionalNativeModule<Nativo>("LeitorNotificacoes");
}

/** Módulo nativo (só no APK Android). Na web e no Expo Go é null. */
export const leitorNativo: Nativo | null = carregar();
