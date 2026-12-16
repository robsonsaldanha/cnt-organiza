import { Colunas, Grupo, Linha, Tela, Texto, useLayout, useTema } from "@organiza/ui";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { router } from "expo-router";
import { Platform, View } from "react-native";
import { useSessao } from "../../../lib/sessao";

const NOME_PAPEL = {
  admin_familia: "Administrador da família",
  adulto: "Adulto",
  dependente: "Dependente",
} as const;

export default function Ajustes() {
  const { eu, familia, ehAdmin, sair } = useSessao();
  const { cor } = useTema();
  const { largo } = useLayout();
  if (!eu) return null;
  // No PC fica na coluna da esquerda, sob o perfil; no celular, no fim (padrão iOS).
  const conta = (
    <Grupo titulo="Conta">
      <Linha
        icone="key"
        corIcone="#8e8e93"
        titulo="Trocar senha"
        aoTocar={() => router.push("/trocar-senha")}
      />
      <Linha titulo="Sair" destrutiva aoTocar={sair} seta={false} />
    </Grupo>
  );
  const iniciais = eu.nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <Tela titulo="Ajustes">
      <Colunas minima={420}>
        <View>
          <Grupo>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: cor.primaria,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Texto variante="titulo3" style={{ color: "#fff" }}>
                  {iniciais}
                </Texto>
              </View>
              <View style={{ flex: 1 }}>
                <Texto variante="titulo3">{eu.nome}</Texto>
                <Texto variante="subtitulo" cor="suave">
                  {eu.email}
                </Texto>
                <Texto variante="nota" cor="suave">
                  {eu.eDev
                    ? "Suporte (dev)"
                    : familia
                      ? `${familia.nome} · ${NOME_PAPEL[familia.papel]}`
                      : ""}
                </Texto>
              </View>
            </View>
          </Grupo>

          {largo ? conta : null}
        </View>

        <View>
          {familia ? (
            <Grupo titulo="Família">
              <Linha
                icone="repeat"
                corIcone="#007aff"
                titulo="Compromissos"
                aoTocar={() => router.push("/compromissos")}
              />
              <Linha
                icone="wallet"
                corIcone="#34c759"
                titulo="Contas e cartões"
                aoTocar={() => router.push("/contas")}
              />
              <Linha
                icone="pricetags"
                corIcone="#ff9500"
                titulo="Categorias"
                aoTocar={() => router.push("/categorias")}
              />
              {ehAdmin ? (
                <Linha
                  icone="people"
                  corIcone="#5856d6"
                  titulo="Usuários"
                  aoTocar={() => router.push("/usuarios")}
                />
              ) : null}
              {ehAdmin ? (
                <Linha
                  icone="eye"
                  corIcone="#007aff"
                  titulo="Quem vê quem"
                  aoTocar={() => router.push("/visibilidade")}
                />
              ) : null}
            </Grupo>
          ) : null}

          {Platform.OS === "android" ? (
            <Grupo
              titulo="Celular"
              rodape="O app lê só as notificações dos bancos que você escolher. O texto não sai do celular."
            >
              <Linha
                icone="notifications"
                corIcone="#ff3b30"
                titulo="Notificações dos bancos"
                aoTocar={() => router.push("/notificacoes")}
              />
            </Grupo>
          ) : (
            <Grupo
              titulo="Celular"
              rodape="Instale no Android para registrar gastos a partir das notificações do banco."
            >
              <Linha
                icone="logo-android"
                corIcone="#34c759"
                titulo="Baixar o app para Android"
                aoTocar={() => router.push("/baixar-app")}
              />
            </Grupo>
          )}

          {eu.eDev ? (
            <Grupo titulo="Suporte">
              <Linha
                icone="construct"
                corIcone="#8e8e93"
                titulo="Painel de suporte"
                aoTocar={() => router.push("/dev")}
              />
            </Grupo>
          ) : null}
          {largo ? null : conta}
        </View>
      </Colunas>

      <Texto variante="legenda" cor="desativado" style={{ textAlign: "center", marginTop: 24 }}>
        CNT Organiza {Constants.expoConfig?.version ?? ""}
        {rotuloAtualizacao()}
      </Texto>
    </Tela>
  );
}

/** No app Android: data da atualização em uso (ou "original do APK"), para conferir se atualizou. */
function rotuloAtualizacao(): string {
  if (Platform.OS !== "android" || !Updates.isEnabled) return "";
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return " · original do APK";
  const d = Updates.createdAt;
  const dois = (n: number) => String(n).padStart(2, "0");
  return ` · atualização de ${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
