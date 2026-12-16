import { Botao, Texto, useTema } from "@organiza/ui";
import * as Application from "expo-application";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import * as Updates from "expo-updates";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Linking, Modal, Platform, View } from "react-native";
import { api, BASE_API } from "../lib/api";
import { decidirApk, lerMetadados } from "../lib/atualizacao";

const INTERVALO_MS = 60 * 60 * 1000; // ao voltar para o app, confere no máximo 1x por hora
const PAGINA_DOWNLOAD = `${BASE_API}/baixar-app`;

type Estado =
  | { tipo: "livre" }
  | { tipo: "aplicando" }
  | { tipo: "apkObrigatorio" }
  | { tipo: "baixandoApk"; progresso: number | null; obrigatorio: boolean };

function perguntar(titulo: string, mensagem: string): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      titulo,
      mensagem,
      [
        { text: "Agora não", style: "cancel", onPress: () => resolve(false) },
        { text: "Atualizar", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

/** Caminho antigo: abre o download no navegador (link direto se há sessão; senão, o site). */
async function abrirDownloadApk() {
  try {
    const { url } = await api<{ url: string }>("/api/app/android/link", { metodo: "POST" });
    await Linking.openURL(`${BASE_API}${url}`);
  } catch {
    await Linking.openURL(PAGINA_DOWNLOAD);
  }
}

const FLAG_GRANT_READ_URI_PERMISSION = 1;

/**
 * Baixa o APK novo dentro do app e abre o instalador do Android (a tela "Instalar" é do sistema e
 * não dá para pular fora da Play Store). Na primeira vez, o Android pede para permitir instalar
 * apps vindos do CNT Organiza. Qualquer falha cai no caminho antigo (navegador).
 */
async function instalarApk(aoProgresso: (p: number | null) => void) {
  try {
    const { url } = await api<{ url: string }>("/api/app/android/link", { metodo: "POST" });
    const destino = `${FileSystem.cacheDirectory}atualizacao.apk`;
    await FileSystem.deleteAsync(destino, { idempotent: true });
    const download = FileSystem.createDownloadResumable(
      `${BASE_API}${url}`,
      destino,
      {},
      ({ totalBytesWritten, totalBytesExpectedToWrite }) =>
        aoProgresso(
          totalBytesExpectedToWrite > 0 ? totalBytesWritten / totalBytesExpectedToWrite : null,
        ),
    );
    const r = await download.downloadAsync();
    if (!r || r.status !== 200) throw new Error(`download ${r?.status}`);
    const conteudo = await FileSystem.getContentUriAsync(r.uri);
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: conteudo,
      flags: FLAG_GRANT_READ_URI_PERMISSION,
      type: "application/vnd.android.package-archive",
    });
  } catch {
    await abrirDownloadApk();
  }
}

/**
 * Confere atualizações ao abrir o app (e ao voltar para ele, no máximo 1x por hora).
 * Só no APK de produção; na web o site já é sempre a última versão.
 */
export function Atualizador() {
  const { cor } = useTema();
  const [estado, setEstado] = useState<Estado>({ tipo: "livre" });
  const ultima = useRef(0);
  const rodando = useRef(false);

  const conferir = useCallback(async () => {
    if (Platform.OS !== "android" || __DEV__ || !Updates.isEnabled) return;
    if (rodando.current || Date.now() - ultima.current < INTERVALO_MS) return;
    rodando.current = true;
    ultima.current = Date.now();
    try {
      // 1) APK novo (parte nativa)?
      try {
        const r = await fetch(`${BASE_API}/api/app/android/versao`);
        if (r.ok) {
          const servidor = (await r.json()) as { build: number | null; minimoBuild: number | null };
          const instalado = Number(Application.nativeBuildVersion);
          const decisao = decidirApk(Number.isFinite(instalado) ? instalado : null, servidor);
          if (decisao === "obrigatoria") {
            setEstado({ tipo: "apkObrigatorio" });
            return;
          }
          if (
            decisao === "opcional" &&
            (await perguntar(
              "Nova versão do app",
              "Há uma versão nova do app. Quer instalar agora? Ela é baixada aqui mesmo.",
            ))
          ) {
            setEstado({ tipo: "baixandoApk", progresso: null, obrigatorio: false });
            await instalarApk((p) =>
              setEstado({ tipo: "baixandoApk", progresso: p, obrigatorio: false }),
            );
            setEstado({ tipo: "livre" });
            return;
          }
        }
      } catch {
        // sem internet: segue
      }

      // 2) Atualização de código (sem APK)
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) return;
      const { obrigatoria, mensagem } = lerMetadados(r.manifest);
      if (!obrigatoria) {
        const quer = await perguntar(
          "Atualização disponível",
          `${mensagem ? `${mensagem}\n\n` : ""}Quer atualizar agora? Leva alguns segundos.`,
        );
        if (!quer) return;
      }
      setEstado({ tipo: "aplicando" });
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      // Falha ao baixar não pode travar o app: segue na versão atual e tenta na próxima vez.
      setEstado({ tipo: "livre" });
    } finally {
      rodando.current = false;
    }
  }, []);

  useEffect(() => {
    void conferir();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void conferir();
    });
    return () => sub.remove();
  }, [conferir]);

  if (estado.tipo === "livre") return null;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={() => {}}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 32,
          gap: 16,
          backgroundColor: cor.fundo,
        }}
      >
        {estado.tipo === "baixandoApk" ? (
          <>
            <ActivityIndicator size="large" color={cor.primaria} />
            <Texto variante="titulo3">Baixando a nova versão…</Texto>
            <Texto cor="suave" style={{ textAlign: "center" }}>
              {estado.progresso != null ? `${Math.round(estado.progresso * 100)}%` : ""}
              {"\n"}Depois, toque em “Instalar” na tela do Android. Seus dados continuam salvos.
            </Texto>
          </>
        ) : estado.tipo === "aplicando" ? (
          <>
            <ActivityIndicator size="large" color={cor.primaria} />
            <Texto variante="titulo3">Atualizando o app…</Texto>
            <Texto cor="suave" style={{ textAlign: "center" }}>
              Só um instante. O app reabre sozinho.
            </Texto>
          </>
        ) : (
          <>
            <Texto variante="titulo3" style={{ textAlign: "center" }}>
              Atualização obrigatória
            </Texto>
            <Texto cor="suave" style={{ textAlign: "center" }}>
              Esta versão do app não funciona mais. Instale a nova (seus dados continuam salvos).
            </Texto>
            <Botao
              titulo="Instalar nova versão"
              aoTocar={() => {
                setEstado({ tipo: "baixandoApk", progresso: null, obrigatorio: true });
                void instalarApk((p) =>
                  setEstado({ tipo: "baixandoApk", progresso: p, obrigatorio: true }),
                ).finally(() => setEstado({ tipo: "apkObrigatorio" }));
              }}
            />
          </>
        )}
      </View>
    </Modal>
  );
}
