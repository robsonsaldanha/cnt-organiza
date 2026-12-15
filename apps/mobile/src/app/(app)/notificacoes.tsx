import { NOMES_BANCOS, PACOTES_BANCOS, type BancoLido } from "@organiza/shared/src/leitores";
import { Botao, Faixa, Grupo, Interruptor, Linha, Tela, Texto } from "@organiza/ui";
import { useFocusEffect } from "expo-router";
import { Stack } from "expo-router/stack";
import { useCallback, useState } from "react";
import { PermissionsAndroid, Platform, View } from "react-native";
import { leitorNativo } from "../../../modules/leitor-notificacoes/src";
import { naoReconhecidas } from "../../lib/notificacoes";
import { copiar } from "../../lib/dialogo";

const BANCOS = Object.keys(PACOTES_BANCOS) as Exclude<BancoLido, "outro">[];

/** Liga a leitura das notificações dos bancos escolhidos. Tudo vira sugestão "A confirmar". */
export default function Notificacoes() {
  const [permissao, setPermissao] = useState(false);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [, forcar] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!leitorNativo) return;
      setPermissao(leitorNativo.temPermissao());
      setEscolhidos(leitorNativo.pacotes());
      if (Platform.OS === "android" && Number(Platform.Version) >= 33) {
        void PermissionsAndroid.request("android.permission.POST_NOTIFICATIONS" as never);
      }
    }, []),
  );

  if (!leitorNativo) {
    return (
      <Tela titulo="Notificações">
        <Faixa texto="Disponível só no app Android instalado pelo APK." tom="alerta" />
      </Tela>
    );
  }

  function alternar(banco: Exclude<BancoLido, "outro">, ligar: boolean) {
    const pacotes = PACOTES_BANCOS[banco];
    const novos = ligar
      ? [...new Set([...escolhidos, ...pacotes])]
      : escolhidos.filter((p) => !pacotes.includes(p));
    leitorNativo!.definirPacotes(novos);
    setEscolhidos(novos);
  }

  return (
    <>
      <Stack.Screen options={{ title: "Notificações dos bancos" }} />
      <Tela semTopo>
        <Grupo
          titulo="Acesso"
          rodape="O Android pede uma permissão especial para um app ler notificações de outros. O CNT Organiza só olha os bancos marcados abaixo, interpreta no próprio celular e envia só valor, data e estabelecimento."
        >
          <Linha
            icone={permissao ? "checkmark-circle" : "alert-circle"}
            corIcone={permissao ? "#34c759" : "#ff9500"}
            titulo={permissao ? "Acesso liberado" : "Acesso não liberado"}
            subtitulo={
              permissao ? undefined : "Toque para abrir as configurações e ativar o CNT Organiza."
            }
            aoTocar={() => leitorNativo!.abrirConfiguracao()}
          />
        </Grupo>
        <Grupo
          titulo="Bancos"
          rodape="Cada notificação de valor vira uma sugestão em A confirmar. Nada é lançado sem você salvar."
        >
          {BANCOS.map((b) => (
            <Linha
              key={b}
              titulo={NOMES_BANCOS[b]}
              direita={
                <Interruptor
                  valor={PACOTES_BANCOS[b].some((p) => escolhidos.includes(p))}
                  aoMudar={(v) => alternar(b, v)}
                  acessibilidade={`Ler notificações do ${NOMES_BANCOS[b]}`}
                />
              }
            />
          ))}
        </Grupo>
        <Grupo
          titulo="Diagnóstico"
          rodape="Notificações de banco que o app não entendeu direito (só desta sessão, só neste celular). Toque para copiar e mandar para o suporte melhorar o leitor."
        >
          {naoReconhecidas.length === 0 ? (
            <Linha titulo="Nada por aqui" />
          ) : (
            naoReconhecidas.map((n, i) => (
              <Linha
                key={`${n.quando}-${i}`}
                titulo={n.titulo || n.pacote}
                subtitulo={n.texto}
                aoTocar={() => copiar(`${n.pacote}\n${n.titulo}\n${n.texto}`)}
                seta={false}
              />
            ))
          )}
        </Grupo>
        <View style={{ margin: 16 }}>
          <Botao titulo="Atualizar" estilo="tingido" aoTocar={() => forcar((x) => x + 1)} />
        </View>
        <Texto variante="nota" cor="suave" style={{ marginHorizontal: 32, textAlign: "center" }}>
          Dica: se o Android encerrar o app para economizar bateria, desative a otimização de
          bateria para o CNT Organiza.
        </Texto>
      </Tela>
    </>
  );
}
