import Ionicons from "@expo/vector-icons/Ionicons";
import { Texto, useTema } from "@organiza/ui";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Etiqueta, Lista, Membro, Tarefa } from "../../lib/tarefas";
import { CORES_PRIORIDADE, rotuloPrazo } from "../../lib/tarefasRegras";

/** Bolinha de concluir (cor da prioridade na borda). */
export function Bolinha({
  feita,
  prioridade,
  aoTocar,
  rotulo,
}: {
  feita: boolean;
  prioridade: Tarefa["prioridade"];
  aoTocar: () => void;
  rotulo: string;
}) {
  const { cor } = useTema();
  const corBorda = CORES_PRIORIDADE[prioridade] || cor.bordaForte;
  return (
    <Pressable
      onPress={aoTocar}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: feita }}
      accessibilityLabel={rotulo}
      style={[
        estilos.bolinha,
        {
          borderColor: feita ? cor.sucesso : corBorda,
          backgroundColor: feita ? cor.sucesso : "transparent",
        },
      ]}
    >
      {feita ? <Ionicons name="checkmark" size={15} color="#fff" /> : null}
    </Pressable>
  );
}

/** Primeiro nome. */
export function primeiroNome(nome: string | undefined): string {
  return (nome ?? "").split(/\s+/)[0] ?? "";
}

/** Uma tarefa numa lista: bolinha, título e o resumo (prazo, lista, etiquetas, checklist). */
export function LinhaTarefa({
  t,
  hoje,
  listas,
  etiquetas,
  membros,
  mostrarLista = true,
  aoConcluir,
  aoAbrir,
  aoSegurar,
}: {
  t: Tarefa;
  hoje: string;
  listas: Lista[];
  etiquetas: Etiqueta[];
  membros: Membro[];
  mostrarLista?: boolean;
  aoConcluir: (t: Tarefa) => void;
  aoAbrir: (t: Tarefa) => void;
  aoSegurar?: (t: Tarefa) => void;
}) {
  const { cor } = useTema();
  const feita = t.status !== "aberta";
  const atrasada = !feita && !!t.prazo && t.prazo < hoje;
  const lista = mostrarLista ? listas.find((l) => l.id === t.listaId) : undefined;
  const feitos = t.itens.filter((i) => i.feito).length;
  const nomesEtiquetas = t.etiquetas
    .map((id) => etiquetas.find((e) => e.id === id)?.nome)
    .filter(Boolean);
  const responsavel = t.responsaveis
    .map((r) => primeiroNome(membros.find((m) => m.id === r)?.nome))
    .filter(Boolean)
    .join(", ");
  const meta: { icone?: ComponentProps<typeof Ionicons>["name"]; texto: string; cor?: string }[] =
    [];
  if (t.prazo)
    meta.push({
      icone: "calendar-outline",
      texto: rotuloPrazo(t.prazo, t.hora, hoje),
      cor: atrasada ? cor.perigo : t.prazo === hoje ? cor.sucesso : undefined,
    });
  if (t.repeticao) meta.push({ icone: "repeat", texto: "" });
  if (t.lembreteMinutos !== null && !feita) meta.push({ icone: "alarm-outline", texto: "" });
  if (t.itens.length)
    meta.push({
      icone: t.tipo === "mercado" ? "cart-outline" : "checkbox-outline",
      texto: `${feitos}/${t.itens.length}`,
    });
  if (responsavel)
    meta.push({
      icone: t.responsaveis.length > 1 ? "people-outline" : "person-outline",
      texto: responsavel,
    });
  if (lista) meta.push({ icone: "list-outline", texto: lista.nome });
  for (const n of nomesEtiquetas) meta.push({ texto: `#${n}` });

  return (
    <Pressable
      onPress={() =>
        // Mercado abre a tela da compra (itens por categoria, quem pega).
        t.tipo === "mercado"
          ? router.push({ pathname: "/tarefas/compra", params: { id: t.id } })
          : aoAbrir(t)
      }
      onLongPress={aoSegurar ? () => aoSegurar(t) : undefined}
      accessibilityRole="button"
      accessibilityLabel={t.titulo}
      style={({ pressed }) => [
        estilos.linha,
        { backgroundColor: pressed ? cor.superficie2 : "transparent" },
      ]}
    >
      <Bolinha
        feita={feita}
        prioridade={t.prioridade}
        aoTocar={() => aoConcluir(t)}
        rotulo={feita ? `Reabrir ${t.titulo}` : `Concluir ${t.titulo}`}
      />
      <View style={estilos.meio}>
        <Texto
          numberOfLines={2}
          cor={feita ? "suave" : "texto"}
          style={feita ? { textDecorationLine: "line-through" } : undefined}
        >
          {t.titulo}
        </Texto>
        {meta.length ? (
          <View style={estilos.meta}>
            {meta.map((m, i) => (
              <View key={i} style={estilos.metaItem}>
                {m.icone ? (
                  <Ionicons name={m.icone} size={13} color={m.cor ?? cor.textoSuave} />
                ) : null}
                {m.texto ? (
                  <Texto
                    variante="nota"
                    style={{ color: m.cor ?? cor.textoSuave }}
                    numberOfLines={1}
                  >
                    {m.texto}
                  </Texto>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    minHeight: 48,
  },
  bolinha: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -1,
  },
  meio: { flex: 1, gap: 3 },
  meta: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, rowGap: 2 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 3 },
});
