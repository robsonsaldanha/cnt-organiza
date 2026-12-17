import { Carregando, Faixa, Grupo, Interruptor, Linha, Tela, Texto } from "@organiza/ui";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { ErroApi } from "../../../../lib/api";
import { avisar } from "../../../../lib/dialogo";
import { fit, type Perfil } from "../../../../lib/fitness";
import { reagendarFitness } from "../../../../lib/lembretesFitness";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Config = NonNullable<Perfil["lembretes"]>;
const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const horaOk = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

const PADRAO: Required<{ [K in keyof Config]: NonNullable<Config[K]> }> = {
  treino: { ativo: false, hora: "18:00", dias: [1, 3, 5] },
  refeicoes: { ativo: false, horarios: ["07:30", "12:00", "19:30"] },
  agua: { ativo: false, de: "08:00", ate: "20:00", intervaloMin: 120 },
  pesagem: { ativo: false, diaSemana: 1, hora: "07:00" },
};

export default function LembretesFitness() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const {
    dados: perfil,
    erro,
    carregando,
  } = useDados(async () => (await fit.perfil(fid)).dados, [fid]);
  const [cfg, setCfg] = useState<typeof PADRAO | null>(null);
  const [salvando, setSalvando] = useState(false);
  if (perfil && !cfg)
    setCfg({
      treino: perfil.lembretes?.treino ?? PADRAO.treino,
      refeicoes: perfil.lembretes?.refeicoes ?? PADRAO.refeicoes,
      agua: perfil.lembretes?.agua ?? PADRAO.agua,
      pesagem: perfil.lembretes?.pesagem ?? PADRAO.pesagem,
    });

  async function salvar() {
    if (!perfil || !cfg) return;
    const horas = [
      cfg.treino.hora,
      cfg.agua.de,
      cfg.agua.ate,
      cfg.pesagem.hora,
      ...cfg.refeicoes.horarios,
    ];
    if (!horas.every(horaOk)) return avisar("Horário inválido", "Use HH:MM, por exemplo 07:30.");
    if (cfg.treino.ativo && !cfg.treino.dias.length) return avisar("Escolha os dias do treino");
    if (cfg.agua.de >= cfg.agua.ate) return avisar("Água: o início precisa ser antes do fim");
    setSalvando(true);
    try {
      const novo = { ...perfil, lembretes: cfg };
      await fit.salvarPerfil(fid, novo);
      const n = await reagendarFitness(novo);
      const algum = Object.values(cfg).some((c) => c.ativo);
      if (algum && n === 0 && Platform.OS !== "web")
        avisar(
          "Lembretes salvos",
          "Mas o celular não deixou agendar: libere as notificações do app nas configurações do Android.",
        );
      router.back();
    } catch (e) {
      avisar("Não foi possível salvar", e instanceof ErroApi ? e.message : undefined);
    } finally {
      setSalvando(false);
    }
  }

  const muda = <K extends keyof typeof PADRAO>(k: K, v: Partial<(typeof PADRAO)[K]>) =>
    setCfg((c) => (c ? { ...c, [k]: { ...c[k], ...v } } : c));

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Lembretes",
          headerRight: () => (
            <Pressable onPress={() => void salvar()} hitSlop={10} disabled={salvando}>
              <Texto variante="destaque" cor="primaria">
                {salvando ? "Salvando…" : "Salvar"}
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {Platform.OS === "web" ? (
          <Faixa
            texto="Os lembretes tocam só no app do celular. Aqui dá para configurar."
            tom="info"
          />
        ) : null}
        {carregando && !cfg ? <Carregando /> : null}
        {perfil === null && !carregando ? (
          <Faixa texto="Preencha o perfil na aba Hoje primeiro." tom="info" />
        ) : null}
        {cfg ? (
          <>
            <Grupo titulo="Treino">
              <Linha
                titulo="Lembrar do treino"
                direita={
                  <Interruptor
                    valor={cfg.treino.ativo}
                    aoMudar={(v) => muda("treino", { ativo: v })}
                  />
                }
              />
              {cfg.treino.ativo ? (
                <>
                  <CampoLinha
                    rotulo="Horário"
                    value={cfg.treino.hora}
                    onChangeText={(t) => muda("treino", { hora: t })}
                    maxLength={5}
                  />
                  <View
                    style={{ flexDirection: "row", gap: 6, padding: 12, justifyContent: "center" }}
                  >
                    {DIAS.map((d, i) => {
                      const on = cfg.treino.dias.includes(i);
                      return (
                        <Pressable
                          key={i}
                          onPress={() =>
                            muda("treino", {
                              dias: on
                                ? cfg.treino.dias.filter((x) => x !== i)
                                : [...cfg.treino.dias, i].sort(),
                            })
                          }
                          accessibilityLabel={`${NOMES_DIAS[i]}${on ? ", marcado" : ""}`}
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 19,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: on ? "#5856D6" : "transparent",
                            borderWidth: 1,
                            borderColor: "#5856D6",
                          }}
                        >
                          <Texto style={{ color: on ? "#fff" : "#5856D6" }}>{d}</Texto>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </Grupo>

            <Grupo titulo="Refeições" rodape="Horários separados por vírgula.">
              <Linha
                titulo="Lembrar de registrar"
                direita={
                  <Interruptor
                    valor={cfg.refeicoes.ativo}
                    aoMudar={(v) => muda("refeicoes", { ativo: v })}
                  />
                }
              />
              {cfg.refeicoes.ativo ? (
                <CampoLinha
                  rotulo="Horários"
                  value={cfg.refeicoes.horarios.join(", ")}
                  onChangeText={(t) =>
                    muda("refeicoes", {
                      horarios: t
                        .split(",")
                        .map((h) => h.trim())
                        .filter(Boolean)
                        .slice(0, 10),
                    })
                  }
                />
              ) : null}
            </Grupo>

            <Grupo titulo="Água">
              <Linha
                titulo="Lembrar de beber água"
                direita={
                  <Interruptor valor={cfg.agua.ativo} aoMudar={(v) => muda("agua", { ativo: v })} />
                }
              />
              {cfg.agua.ativo ? (
                <>
                  <CampoLinha
                    rotulo="Das"
                    value={cfg.agua.de}
                    onChangeText={(t) => muda("agua", { de: t })}
                    maxLength={5}
                  />
                  <CampoLinha
                    rotulo="Até"
                    value={cfg.agua.ate}
                    onChangeText={(t) => muda("agua", { ate: t })}
                    maxLength={5}
                  />
                  <View style={{ flexDirection: "row", gap: 8, padding: 12 }}>
                    {[60, 90, 120, 180].map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => muda("agua", { intervaloMin: m })}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 8,
                          alignItems: "center",
                          backgroundColor: cfg.agua.intervaloMin === m ? "#32ADE6" : "transparent",
                          borderWidth: 1,
                          borderColor: "#32ADE6",
                        }}
                      >
                        <Texto style={{ color: cfg.agua.intervaloMin === m ? "#fff" : "#32ADE6" }}>
                          {m < 120 ? `${m} min` : `${m / 60} h`}
                        </Texto>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
            </Grupo>

            <Grupo titulo="Pesagem">
              <Linha
                titulo="Lembrar de se pesar"
                direita={
                  <Interruptor
                    valor={cfg.pesagem.ativo}
                    aoMudar={(v) => muda("pesagem", { ativo: v })}
                  />
                }
              />
              {cfg.pesagem.ativo ? (
                <>
                  <CampoLinha
                    rotulo="Horário"
                    value={cfg.pesagem.hora}
                    onChangeText={(t) => muda("pesagem", { hora: t })}
                    maxLength={5}
                  />
                  <View
                    style={{ flexDirection: "row", gap: 6, padding: 12, justifyContent: "center" }}
                  >
                    {DIAS.map((d, i) => (
                      <Pressable
                        key={i}
                        onPress={() => muda("pesagem", { diaSemana: i })}
                        accessibilityLabel={NOMES_DIAS[i]}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: cfg.pesagem.diaSemana === i ? "#FF3B30" : "transparent",
                          borderWidth: 1,
                          borderColor: "#FF3B30",
                        }}
                      >
                        <Texto style={{ color: cfg.pesagem.diaSemana === i ? "#fff" : "#FF3B30" }}>
                          {d}
                        </Texto>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
            </Grupo>
            <Texto variante="legenda" cor="suave" style={{ marginHorizontal: 20 }}>
              Os lembretes ficam neste celular e são renovados sempre que você abre o Fitness. O
              texto não mostra nenhum dado seu.
            </Texto>
          </>
        ) : null}
      </Tela>
    </>
  );
}
