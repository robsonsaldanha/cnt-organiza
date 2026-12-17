import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/**
 * Lembretes locais no celular (tarefas, treino, refeições...). Cada módulo agenda os seus com uma
 * `origem`; agendar de novo substitui os anteriores da mesma origem. Na web não faz nada.
 */
export type Origem = "tarefas" | "fitness";
export type Lembrete = { id: string; quando: Date; titulo: string; corpo?: string };

const CANAL = "lembretes";
let preparado = false;

async function preparar(pedir = true): Promise<boolean> {
  if (Platform.OS === "web") return false;
  if (!preparado) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    if (Platform.OS === "android")
      await Notifications.setNotificationChannelAsync(CANAL, {
        name: "Lembretes",
        importance: Notifications.AndroidImportance.HIGH,
      });
    preparado = true;
  }
  const atual = await Notifications.getPermissionsAsync();
  if (atual.granted) return true;
  if (!pedir || !atual.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Substitui os lembretes futuros de uma origem. Devolve quantos foram agendados.
 * Sem itens, só limpa (e não pede permissão de notificação à toa).
 */
export async function agendarLembretes(origem: Origem, itens: Lembrete[]): Promise<number> {
  if (!(await preparar(itens.length > 0))) return 0;
  const agendados = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of agendados)
    if ((n.content.data as { origem?: string } | null)?.origem === origem)
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
  const agora = Date.now();
  let total = 0;
  // O Android limita a quantidade de alarmes por app: só os próximos 50 de cada origem.
  for (const l of itens
    .filter((i) => i.quando.getTime() > agora)
    .sort((a, b) => a.quando.getTime() - b.quando.getTime())
    .slice(0, 50)) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${origem}:${l.id}`,
      content: { title: l.titulo, body: l.corpo ?? "", data: { origem, id: l.id } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: l.quando,
        channelId: CANAL,
      },
    });
    total++;
  }
  return total;
}

/** Apaga todos os lembretes deste aparelho (ao sair da conta). */
export async function limparLembretes(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
