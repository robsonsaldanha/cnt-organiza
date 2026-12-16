import Ionicons from "@expo/vector-icons/Ionicons";
import { Texto, useLayout, useTema, type NomeIcone } from "@organiza/ui";
import { router, usePathname, type Href } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useContagemConfirmar } from "../lib/contagem";
import { useSessao } from "../lib/sessao";

import MARCA from "../../assets/marca.png";

type Item = {
  rota: string;
  titulo: string;
  icone: NomeIcone;
  iconeAtivo: NomeIcone;
  soFamilia?: boolean;
  soAdmin?: boolean;
  soDev?: boolean;
};

const PRINCIPAIS: Item[] = [
  { rota: "/inicio", titulo: "Início", icone: "home-outline", iconeAtivo: "home" },
  {
    rota: "/financas/lancamentos",
    titulo: "Lançamentos",
    icone: "list-outline",
    iconeAtivo: "list",
    soFamilia: true,
  },
  {
    rota: "/financas/confirmar",
    titulo: "A confirmar",
    icone: "notifications-outline",
    iconeAtivo: "notifications",
    soFamilia: true,
  },
  {
    rota: "/financas/pagar",
    titulo: "A pagar",
    icone: "calendar-outline",
    iconeAtivo: "calendar",
    soFamilia: true,
  },
  {
    rota: "/tarefas",
    titulo: "Tarefas",
    icone: "checkbox-outline",
    iconeAtivo: "checkbox",
    soFamilia: true,
  },
  {
    rota: "/fitness",
    titulo: "Fitness",
    icone: "barbell-outline",
    iconeAtivo: "barbell",
    soFamilia: true,
  },
];

const CADASTROS: Item[] = [
  {
    rota: "/compromissos",
    titulo: "Compromissos",
    icone: "repeat-outline",
    iconeAtivo: "repeat",
    soFamilia: true,
  },
  {
    rota: "/contas",
    titulo: "Contas e cartões",
    icone: "wallet-outline",
    iconeAtivo: "wallet",
    soFamilia: true,
  },
  {
    rota: "/categorias",
    titulo: "Categorias",
    icone: "pricetags-outline",
    iconeAtivo: "pricetags",
    soFamilia: true,
  },
  {
    rota: "/usuarios",
    titulo: "Usuários",
    icone: "people-outline",
    iconeAtivo: "people",
    soAdmin: true,
  },
  {
    rota: "/dev",
    titulo: "Painel de suporte",
    icone: "construct-outline",
    iconeAtivo: "construct",
    soDev: true,
  },
  { rota: "/ajustes", titulo: "Ajustes", icone: "settings-outline", iconeAtivo: "settings" },
];

/**
 * Navegação do site no PC: barra fixa à esquerda em todas as telas logadas.
 * Tela ampla: ícone + nome. Tela média: só ícones (o nome aparece ao passar o mouse).
 */
export function BarraLateral() {
  const { cor } = useTema();
  const { amplo } = useLayout();
  const { eu, familia, ehAdmin } = useSessao();
  const caminho = usePathname();
  const aConfirmar = useContagemConfirmar();

  const visivel = (i: Item) =>
    (!i.soFamilia || !!familia) && (!i.soAdmin || ehAdmin) && (!i.soDev || !!eu?.eDev);

  const botao = (i: Item) => {
    const ativo = caminho === i.rota || caminho.startsWith(`${i.rota}/`);
    const corItem = ativo ? cor.primaria : cor.texto;
    const selo = i.rota === "/financas/confirmar" && aConfirmar > 0 ? aConfirmar : null;
    return (
      <Pressable
        key={i.rota}
        onPress={() => router.navigate(i.rota as Href)}
        accessibilityRole="link"
        accessibilityState={{ selected: ativo }}
        accessibilityLabel={i.titulo}
        {...({ title: amplo ? undefined : i.titulo } as object)}
        style={(estado) => [
          estilos.item,
          !amplo && estilos.itemCompacto,
          {
            backgroundColor: ativo
              ? cor.primaria + "1f"
              : (estado as { hovered?: boolean }).hovered
                ? cor.superficie2
                : "transparent",
          },
        ]}
      >
        <View>
          <Ionicons name={ativo ? i.iconeAtivo : i.icone} size={22} color={corItem} />
          {selo !== null && !amplo ? (
            <View style={[estilos.seloPonto, { borderColor: cor.superficie }]} />
          ) : null}
        </View>
        {amplo ? (
          <Texto
            style={{ flex: 1, color: corItem, fontWeight: ativo ? "600" : "400" }}
            numberOfLines={1}
          >
            {i.titulo}
          </Texto>
        ) : null}
        {selo !== null && amplo ? (
          <View style={estilos.selo}>
            <Texto variante="legenda" style={{ color: "#fff", fontWeight: "600" }}>
              {String(selo)}
            </Texto>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View
      style={[
        estilos.barra,
        {
          width: amplo ? 248 : 76,
          backgroundColor: cor.superficie,
          borderRightColor: cor.separador,
        },
      ]}
    >
      <View style={[estilos.marca, !amplo && { justifyContent: "center" }]}>
        <Image source={MARCA} style={estilos.logo} accessibilityIgnoresInvertColors />
        {amplo ? (
          <View style={{ flex: 1 }}>
            <Texto variante="destaque" numberOfLines={1}>
              CNT Organiza
            </Texto>
            {familia ? (
              <Texto variante="nota" cor="suave" numberOfLines={1}>
                {familia.nome}
              </Texto>
            ) : null}
          </View>
        ) : null}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={estilos.itens}>
        {PRINCIPAIS.filter(visivel).map(botao)}
        <View style={[estilos.divisor, { backgroundColor: cor.separador }]} />
        {amplo ? (
          <Texto variante="legenda" cor="suave" style={estilos.secao}>
            CADASTROS E AJUSTES
          </Texto>
        ) : null}
        {CADASTROS.filter(visivel).map(botao)}
      </ScrollView>

      {amplo && eu ? (
        <View style={[estilos.rodape, { borderTopColor: cor.separador }]}>
          <Texto variante="nota" numberOfLines={1}>
            {eu.nome}
          </Texto>
          <Texto variante="legenda" cor="suave" numberOfLines={1}>
            {eu.eDev ? "Suporte" : familia?.papel === "admin_familia" ? "Administrador" : "Membro"}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { height: "100%", borderRightWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  marca: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  logo: { width: 40, height: 40, borderRadius: 10 },
  itens: { marginTop: 20, gap: 2, paddingHorizontal: 10, paddingBottom: 16 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  itemCompacto: { justifyContent: "center", paddingHorizontal: 0 },
  divisor: { height: StyleSheet.hairlineWidth, marginVertical: 10, marginHorizontal: 8 },
  secao: { marginLeft: 12, marginBottom: 4, letterSpacing: 0.4 },
  selo: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: "#ff3b30",
    alignItems: "center",
    justifyContent: "center",
  },
  seloPonto: {
    position: "absolute",
    top: -2,
    right: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    backgroundColor: "#ff3b30",
  },
  rodape: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
});
