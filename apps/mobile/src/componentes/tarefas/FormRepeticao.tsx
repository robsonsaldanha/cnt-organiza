import { Grupo, Linha, Segmentos, Texto, useTema } from "@organiza/ui";
import { Pressable, StyleSheet, View } from "react-native";
import type { Repeticao } from "../../lib/tarefas";
import { descreverRepeticao } from "../../lib/tarefasRegras";
import { CampoLinha } from "../CampoLinha";

type Tipo = "nao" | Repeticao["tipo"];
const LETRAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const UNIDADE = { diaria: "dias", semanal: "semanas", mensal: "meses", anual: "anos" } as const;

/** Configura a repetição: tipo, a cada N, dias da semana, mensal por dia ou "última sexta", base. */
export function FormRepeticao({
  valor,
  aoMudar,
  prazo,
}: {
  valor: Repeticao | null;
  aoMudar: (r: Repeticao | null) => void;
  /** Data prevista (AAAA-MM-DD), para sugerir o dia da semana/mês. */
  prazo: string | null;
}) {
  const { cor } = useTema();
  const tipo: Tipo = valor?.tipo ?? "nao";
  const diaRef = prazo ? Number(prazo.slice(8, 10)) : undefined;
  const semanaRef = prazo ? new Date(`${prazo}T00:00:00Z`).getUTCDay() : 1;

  function mudarTipo(t: Tipo) {
    if (t === "nao") return aoMudar(null);
    const base = valor?.base ?? "prevista";
    if (t === "semanal") return aoMudar({ tipo: t, aCada: 1, dias: [semanaRef], base });
    if (t === "mensal") return aoMudar({ tipo: t, aCada: 1, dia: diaRef, base });
    if (t === "anual") return aoMudar({ tipo: t, aCada: 1, dia: diaRef, base });
    aoMudar({ tipo: t, aCada: 1, base });
  }

  const porSemana = valor?.tipo === "mensal" && valor.semana !== undefined;

  return (
    <Grupo titulo="Repetir" rodape={valor ? descreverRepeticao(valor) : undefined}>
      <View style={{ paddingVertical: 10 }}>
        <Segmentos<Tipo>
          opcoes={[
            { valor: "nao", rotulo: "Não" },
            { valor: "diaria", rotulo: "Dia" },
            { valor: "semanal", rotulo: "Semana" },
            { valor: "mensal", rotulo: "Mês" },
            { valor: "anual", rotulo: "Ano" },
          ]}
          valor={tipo}
          aoMudar={mudarTipo}
        />
      </View>
      {valor ? (
        <>
          <CampoLinha
            rotulo={`A cada (${UNIDADE[valor.tipo]})`}
            value={String(valor.aCada)}
            onChangeText={(t) =>
              aoMudar({
                ...valor,
                aCada: Math.max(1, Math.min(365, Number(t.replace(/\D/g, "")) || 1)),
              })
            }
            keyboardType="number-pad"
          />
          {valor.tipo === "semanal" ? (
            <View style={estilos.dias}>
              {LETRAS.map((l, i) => {
                const ativo = valor.dias?.includes(i) ?? false;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ativo }}
                    accessibilityLabel={NOMES_DIAS[i]}
                    onPress={() => {
                      const dias = new Set(valor.dias ?? []);
                      if (ativo) dias.delete(i);
                      else dias.add(i);
                      aoMudar({ ...valor, dias: [...dias].sort() });
                    }}
                    style={[
                      estilos.dia,
                      { backgroundColor: ativo ? cor.primaria : cor.superficie2 },
                    ]}
                  >
                    <Texto variante="destaque" cor={ativo ? "contraste" : "texto"}>
                      {l}
                    </Texto>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {valor.tipo === "mensal" ? (
            <>
              <View style={{ paddingVertical: 10 }}>
                <Segmentos<"dia" | "semana">
                  opcoes={[
                    { valor: "dia", rotulo: "No dia do mês" },
                    { valor: "semana", rotulo: "Na semana" },
                  ]}
                  valor={porSemana ? "semana" : "dia"}
                  aoMudar={(m) =>
                    aoMudar(
                      m === "dia"
                        ? { tipo: "mensal", aCada: valor.aCada, base: valor.base, dia: diaRef }
                        : {
                            tipo: "mensal",
                            aCada: valor.aCada,
                            base: valor.base,
                            semana: 1,
                            diaSemana: semanaRef,
                          },
                    )
                  }
                />
              </View>
              {porSemana ? (
                <>
                  <View style={{ paddingBottom: 10 }}>
                    <Segmentos<string>
                      opcoes={[
                        { valor: "1", rotulo: "1ª" },
                        { valor: "2", rotulo: "2ª" },
                        { valor: "3", rotulo: "3ª" },
                        { valor: "4", rotulo: "4ª" },
                        { valor: "-1", rotulo: "Última" },
                      ]}
                      valor={String(valor.semana)}
                      aoMudar={(s) => aoMudar({ ...valor, semana: Number(s) })}
                    />
                  </View>
                  <View style={estilos.dias}>
                    {LETRAS.map((l, i) => {
                      const ativo = valor.diaSemana === i;
                      return (
                        <Pressable
                          key={i}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: ativo }}
                          accessibilityLabel={NOMES_DIAS[i]}
                          onPress={() => aoMudar({ ...valor, diaSemana: i })}
                          style={[
                            estilos.dia,
                            { backgroundColor: ativo ? cor.primaria : cor.superficie2 },
                          ]}
                        >
                          <Texto variante="destaque" cor={ativo ? "contraste" : "texto"}>
                            {l}
                          </Texto>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <CampoLinha
                  rotulo="Dia do mês"
                  value={valor.dia ? String(valor.dia) : ""}
                  placeholder={diaRef ? String(diaRef) : "1 a 31"}
                  onChangeText={(t) => {
                    const n = Number(t.replace(/\D/g, ""));
                    aoMudar({ ...valor, dia: n >= 1 && n <= 31 ? n : undefined });
                  }}
                  keyboardType="number-pad"
                />
              )}
            </>
          ) : null}
          <Linha
            titulo="Contar a partir de"
            direita={
              <View style={{ width: 220 }}>
                <Segmentos<Repeticao["base"]>
                  opcoes={[
                    { valor: "prevista", rotulo: "Data" },
                    { valor: "conclusao", rotulo: "Conclusão" },
                  ]}
                  valor={valor.base}
                  aoMudar={(base) => aoMudar({ ...valor, base })}
                />
              </View>
            }
          />
        </>
      ) : null}
    </Grupo>
  );
}

const estilos = StyleSheet.create({
  dias: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 6,
  },
  dia: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
