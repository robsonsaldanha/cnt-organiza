import Ionicons from "@expo/vector-icons/Ionicons";
import { Texto, useTema } from "@organiza/ui";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import {
  dataBr,
  gradeDoMes,
  hojeIso,
  lerData,
  mascaraCentavos,
  mascaraData,
  nomeMes,
  somarMes,
} from "../lib/formato";

/** Campo dentro de uma linha de lista agrupada: rótulo à esquerda, texto à direita (padrão iOS). */
export function CampoLinha({
  rotulo,
  detalhe,
  ...props
}: TextInputProps & { rotulo: string; /** Linha pequena sob o rótulo. */ detalhe?: string }) {
  const { cor } = useTema();
  return (
    <View style={estilos.linha}>
      {detalhe ? (
        <View style={estilos.rotuloComDetalhe}>
          <Texto>{rotulo}</Texto>
          <Texto variante="legenda" cor="suave">
            {detalhe}
          </Texto>
        </View>
      ) : (
        <Texto style={estilos.rotulo}>{rotulo}</Texto>
      )}
      <TextInput
        placeholderTextColor={cor.textoDesativado}
        selectionColor={cor.primaria}
        {...props}
        style={[estilos.campo, { color: cor.texto }, props.style]}
        accessibilityLabel={rotulo}
      />
    </View>
  );
}

/** Valor em destaque (como o app de Wallet): "R$" pequeno e número grande. */
export function CampoValor({
  valor,
  aoMudar,
  cor: corValor,
  permitirNegativo = false,
}: {
  valor: string;
  aoMudar: (t: string) => void;
  cor?: string;
  /** Saldo inicial pode começar negativo (cheque especial). */
  permitirNegativo?: boolean;
}) {
  const { cor } = useTema();
  return (
    <View style={estilos.valorBloco}>
      <Texto variante="titulo2" cor="suave">
        R$
      </Texto>
      <TextInput
        value={valor}
        // Digita em centavos: "2" → 0,02; "205" → 2,05 (como app de banco).
        onChangeText={(t) => aoMudar(mascaraCentavos(t, permitirNegativo))}
        keyboardType={permitirNegativo ? "numbers-and-punctuation" : "number-pad"}
        placeholder="0,00"
        placeholderTextColor={cor.textoDesativado}
        selectionColor={cor.primaria}
        accessibilityLabel="Valor"
        style={[estilos.valor, { color: corValor ?? cor.texto }]}
      />
    </View>
  );
}

const DIAS_SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

/**
 * Data digitável (só números; as barras entram sozinhas) e clicável: o ícone abre um calendário
 * logo abaixo da linha. `valor` e `aoMudar` usam "dd/mm/aaaa".
 */
export function CampoData({
  rotulo,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (t: string) => void;
}) {
  const { cor } = useTema();
  const [aberto, setAberto] = useState(false);
  const iso = lerData(valor);
  const [mes, setMes] = useState((iso ?? hojeIso()).slice(0, 7));
  const hoje = hojeIso();

  function abrir() {
    setMes((lerData(valor) ?? hojeIso()).slice(0, 7));
    setAberto((a) => !a);
  }

  return (
    <View>
      <View style={estilos.linha}>
        <Texto style={estilos.rotulo}>{rotulo}</Texto>
        <TextInput
          value={valor}
          onChangeText={(t) => aoMudar(mascaraData(t))}
          placeholder="dd/mm/aaaa"
          keyboardType="number-pad"
          placeholderTextColor={cor.textoDesativado}
          selectionColor={cor.primaria}
          style={[estilos.campo, { color: cor.texto }]}
          accessibilityLabel={rotulo}
        />
        <Pressable
          onPress={abrir}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Escolher ${rotulo.toLowerCase()} no calendário`}
        >
          <Ionicons
            name={aberto ? "calendar" : "calendar-outline"}
            size={22}
            color={cor.primaria}
          />
        </Pressable>
      </View>
      {aberto ? (
        <View style={estilos.calendario}>
          <View style={estilos.cabecalho}>
            <Pressable
              onPress={() => setMes(somarMes(mes, -1))}
              hitSlop={10}
              accessibilityLabel="Mês anterior"
            >
              <Ionicons name="chevron-back" size={22} color={cor.primaria} />
            </Pressable>
            <Texto variante="destaque">{nomeMes(mes)}</Texto>
            <Pressable
              onPress={() => setMes(somarMes(mes, 1))}
              hitSlop={10}
              accessibilityLabel="Próximo mês"
            >
              <Ionicons name="chevron-forward" size={22} color={cor.primaria} />
            </Pressable>
          </View>
          <View style={estilos.grade}>
            {DIAS_SEMANA.map((d, i) => (
              <View key={`s${i}`} style={estilos.celula}>
                <Texto variante="legenda" cor="suave">
                  {d}
                </Texto>
              </View>
            ))}
            {gradeDoMes(mes).map((dia, i) => {
              const escolhido = dia !== null && dia === iso;
              return (
                <View key={i} style={estilos.celula}>
                  {dia ? (
                    <Pressable
                      onPress={() => {
                        aoMudar(dataBr(dia));
                        setAberto(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={dataBr(dia)}
                      style={[
                        estilos.dia,
                        escolhido && { backgroundColor: cor.primaria },
                        !escolhido && dia === hoje && { borderWidth: 1, borderColor: cor.primaria },
                      ]}
                    >
                      <Texto style={{ color: escolhido ? "#fff" : cor.texto }}>
                        {Number(dia.slice(8))}
                      </Texto>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
          <Pressable
            onPress={() => {
              aoMudar(dataBr(hoje));
              setAberto(false);
            }}
            style={{ alignSelf: "center", paddingVertical: 8 }}
            accessibilityRole="button"
          >
            <Texto cor="primaria">Hoje</Texto>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  calendario: { paddingHorizontal: 12, paddingBottom: 4 },
  cabecalho: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  grade: { flexDirection: "row", flexWrap: "wrap" },
  celula: { width: `${100 / 7}%`, height: 40, alignItems: "center", justifyContent: "center" },
  dia: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  linha: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rotulo: { width: 110 },
  rotuloComDetalhe: { width: 150 },
  campo: { flex: 1, fontSize: 17, paddingVertical: 12, textAlign: "right" },
  valorBloco: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 20,
  },
  valor: {
    fontSize: 44,
    fontWeight: "700",
    minWidth: 120,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
});
