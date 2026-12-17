import { Faixa, Folha, Grupo, Linha, Tela, Texto, Vazio } from "@organiza/ui";
import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { ErroApi } from "../../../../lib/api";
import { confirmar } from "../../../../lib/dialogo";
import { fit, lerNum, num, type AlimentoProprio } from "../../../../lib/fitness";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

const VAZIO: AlimentoProprio = {
  nome: "",
  kcal: 0,
  proteinaG: 0,
  carboidratoG: 0,
  gorduraG: 0,
  fibraG: null,
  sodioMg: null,
  medidas: [],
};

/** Alimentos próprios (ex.: o pão da padaria, um suplemento): valores por 100 g do rótulo. */
export default function MeusAlimentos() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { dados, erro, recarregar } = useDados(() => fit.listar(fid, "alimento"), [fid]);
  const [aberto, setAberto] = useState<{ id: string | null; dados: AlimentoProprio } | null>(null);
  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Meus alimentos",
          headerRight: () => (
            <Pressable onPress={() => setAberto({ id: null, dados: VAZIO })} hitSlop={10}>
              <Texto variante="destaque" cor="primaria">
                Criar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {dados && dados.length === 0 ? (
          <Vazio
            icone="nutrition-outline"
            titulo="Nenhum alimento próprio"
            texto="Não achou na TACO? Cadastre com os valores do rótulo (por 100 g) e as medidas que você usa."
          />
        ) : (
          <Grupo>
            {(dados ?? []).map((a) => (
              <Linha
                key={a.id}
                titulo={a.dados.nome}
                subtitulo={`P ${num(a.dados.proteinaG)} · C ${num(a.dados.carboidratoG)} · G ${num(a.dados.gorduraG)} (100 g)`}
                valor={`${num(a.dados.kcal, 0)} kcal`}
                seta
                aoTocar={() => setAberto({ id: a.id, dados: a.dados })}
              />
            ))}
          </Grupo>
        )}
      </Tela>
      <FormAlimento
        fid={fid}
        estado={aberto}
        aoFechar={() => setAberto(null)}
        aoMudar={() => {
          setAberto(null);
          void recarregar();
        }}
      />
    </>
  );
}

const txt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function FormAlimento({
  fid,
  estado,
  aoFechar,
  aoMudar,
}: {
  fid: string;
  estado: { id: string | null; dados: AlimentoProprio } | null;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const [v, setV] = useState<Record<string, string>>({});
  const [medidas, setMedidas] = useState<{ nome: string; gramas: string }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [atual, setAtual] = useState(estado);
  if (estado !== atual) {
    setAtual(estado);
    if (estado) {
      const d = estado.dados;
      setV({
        nome: d.nome,
        kcal: estado.id ? txt(d.kcal) : "",
        proteinaG: estado.id ? txt(d.proteinaG) : "",
        carboidratoG: estado.id ? txt(d.carboidratoG) : "",
        gorduraG: estado.id ? txt(d.gorduraG) : "",
        fibraG: txt(d.fibraG),
        sodioMg: txt(d.sodioMg),
      });
      setMedidas(d.medidas.map((m) => ({ nome: m.nome, gramas: txt(m.gramas) })));
      setErro(null);
    }
  }
  const campo = (k: string, rotulo: string, teclado: "decimal-pad" | "default" = "decimal-pad") => (
    <CampoLinha
      rotulo={rotulo}
      value={v[k] ?? ""}
      onChangeText={(t) => setV((a) => ({ ...a, [k]: t }))}
      keyboardType={teclado}
      maxLength={k === "nome" ? 120 : 10}
    />
  );

  async function salvar() {
    if (!estado) return;
    const nome = (v.nome ?? "").trim();
    const kcal = lerNum(v.kcal ?? "");
    if (!nome) return setErro("Dê um nome ao alimento.");
    if (kcal == null || kcal < 0 || kcal > 900) return setErro("Calorias por 100 g: de 0 a 900.");
    const n = (k: string) => Math.max(0, lerNum(v[k] ?? "") ?? 0);
    const opc = (k: string) => lerNum(v[k] ?? "");
    const ms = medidas
      .map((m) => ({ nome: m.nome.trim(), gramas: lerNum(m.gramas) ?? 0 }))
      .filter((m) => m.nome && m.gramas > 0);
    const dados: AlimentoProprio = {
      nome,
      kcal,
      proteinaG: n("proteinaG"),
      carboidratoG: n("carboidratoG"),
      gorduraG: n("gorduraG"),
      fibraG: opc("fibraG"),
      sodioMg: opc("sodioMg"),
      medidas: ms,
    };
    try {
      if (estado.id) await fit.salvar(fid, "alimento", estado.id, dados);
      else await fit.criar(fid, "alimento", dados);
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    }
  }

  return (
    <Folha
      visivel={!!estado}
      aoFechar={aoFechar}
      titulo={estado?.id ? "Alimento" : "Novo alimento"}
      acaoTitulo="Salvar"
      aoAcao={() => void salvar()}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>{campo("nome", "Nome", "default")}</Grupo>
      <Grupo titulo="Por 100 g (veja o rótulo)">
        {campo("kcal", "Calorias (kcal)")}
        {campo("proteinaG", "Proteína (g)")}
        {campo("carboidratoG", "Carboidrato (g)")}
        {campo("gorduraG", "Gordura (g)")}
        {campo("fibraG", "Fibra (g)")}
        {campo("sodioMg", "Sódio (mg)")}
      </Grupo>
      <Grupo titulo="Medidas caseiras" rodape="Ex.: “fatia” = 25 g, “scoop” = 30 g.">
        {medidas.map((m, i) => (
          <View key={i} style={{ flexDirection: "row" }}>
            <View style={{ flex: 3 }}>
              <CampoLinha
                rotulo="Medida"
                value={m.nome}
                maxLength={60}
                onChangeText={(t) =>
                  setMedidas((l) => l.map((x, j) => (j === i ? { ...x, nome: t } : x)))
                }
              />
            </View>
            <View style={{ flex: 2 }}>
              <CampoLinha
                rotulo="g"
                value={m.gramas}
                keyboardType="decimal-pad"
                onChangeText={(t) =>
                  setMedidas((l) => l.map((x, j) => (j === i ? { ...x, gramas: t } : x)))
                }
              />
            </View>
          </View>
        ))}
        {medidas.length < 20 ? (
          <Linha
            icone="add-circle"
            titulo="Adicionar medida"
            aoTocar={() => setMedidas((l) => [...l, { nome: "", gramas: "" }])}
          />
        ) : null}
      </Grupo>
      {estado?.id ? (
        <Grupo>
          <Linha
            titulo="Excluir alimento"
            destrutiva
            aoTocar={async () => {
              if (
                !(await confirmar(
                  "Excluir alimento?",
                  "O que já está no diário continua.",
                  "Excluir",
                  true,
                ))
              )
                return;
              await fit.excluir(fid, "alimento", estado.id!);
              aoMudar();
            }}
          />
        </Grupo>
      ) : null}
      <View style={{ height: 24 }} />
    </Folha>
  );
}
