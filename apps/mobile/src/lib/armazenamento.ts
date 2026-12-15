import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Guarda o refresh token. Android: SecureStore (Keystore). Web: localStorage
 * (a CSP do nginx só permite scripts do próprio site, o que reduz o risco de XSS).
 */
const CHAVE = "cnt-organiza.refresh";

export async function lerRefresh(): Promise<string | null> {
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(CHAVE) ?? null;
  return SecureStore.getItemAsync(CHAVE);
}

export async function gravarRefresh(valor: string | null): Promise<void> {
  if (Platform.OS === "web") {
    if (valor) globalThis.localStorage?.setItem(CHAVE, valor);
    else globalThis.localStorage?.removeItem(CHAVE);
    return;
  }
  if (valor) await SecureStore.setItemAsync(CHAVE, valor);
  else await SecureStore.deleteItemAsync(CHAVE);
}
