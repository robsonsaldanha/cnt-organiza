import { Botao, Faixa, Grupo, Linha, Tela, Texto } from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useState } from "react";
import { Linking, Platform, View } from "react-native";
import { api, BASE_API, ErroApi } from "../../lib/api";
import { useDados } from "../../lib/useDados";

type InfoApk = {
  disponivel: boolean;
  versao: string | null;
  tamanhoBytes: number | null;
  publicadoEm: string | null;
};

/** Download do APK Android (só logado). */
export default function BaixarApp() {
  const { dados, erro } = useDados(() => api<InfoApk>("/api/app/android"), []);
  const [baixando, setBaixando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);

  async function baixar() {
    setBaixando(true);
    setFalha(null);
    try {
      const { url } = await api<{ url: string }>("/api/app/android/link", { metodo: "POST" });
      if (Platform.OS === "web") globalThis.location.assign(`${BASE_API}${url}`);
      else await Linking.openURL(`${BASE_API}${url}`);
    } catch (e) {
      setFalha(e instanceof ErroApi ? e.message : "Não foi possível baixar.");
    } finally {
      setBaixando(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: "App para Android" }} />
      <Tela semTopo>
        {erro || falha ? <Faixa texto={(falha ?? erro)!} tom="perigo" /> : null}
        <Grupo titulo="CNT Organiza para Android">
          <Linha titulo="Versão" valor={dados?.versao ?? "—"} />
          <Linha
            titulo="Tamanho"
            valor={
              dados?.tamanhoBytes ? `${(dados.tamanhoBytes / 1024 / 1024).toFixed(1)} MB` : "—"
            }
          />
        </Grupo>
        <View style={{ margin: 16, gap: 12 }}>
          <Botao
            titulo="Baixar APK"
            aoTocar={baixar}
            carregando={baixando}
            desativado={!dados?.disponivel}
          />
          {dados && !dados.disponivel ? (
            <Faixa texto="O APK ainda não foi publicado." tom="alerta" />
          ) : null}
        </View>
        <Grupo titulo="Como instalar">
          <Linha titulo="1. Abra este site no celular Android e toque em Baixar APK" />
          <Linha titulo="2. Abra o arquivo baixado" />
          <Linha titulo={'3. Se o Android pedir, permita "instalar apps desta fonte"'} />
          <Linha titulo="4. Entre com seu e-mail e senha" />
          <Linha titulo="5. Em Ajustes › Notificações dos bancos, ligue os seus bancos" />
        </Grupo>
        <Texto
          variante="nota"
          cor="suave"
          style={{ marginHorizontal: 32, marginTop: 12, textAlign: "center" }}
        >
          O app não está na Play Store. Ele é assinado pela CNT; atualizações chegam pelo próprio
          app.
        </Texto>
      </Tela>
    </>
  );
}
