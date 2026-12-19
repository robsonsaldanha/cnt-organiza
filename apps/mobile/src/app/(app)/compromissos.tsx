import { Carregando, Faixa, Grupo, Linha, Tela, Texto, Vazio } from "@organiza/ui";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable } from "react-native";
import { descreverPrazo, FolhaCompromisso } from "../../componentes/FolhaCompromisso";
import { FormCompromisso } from "../../componentes/FormCompromisso";
import { api } from "../../lib/api";
import { financas, type Compromisso } from "../../lib/financas";
import { dataBr, reais } from "../../lib/formato";
import { useSessao } from "../../lib/sessao";
import { useDados } from "../../lib/useDados";

export default function Compromissos() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const params = useLocalSearchParams<{ id?: string }>();
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(params.id ?? null);
  const { dados, erro, carregando, recarregar } = useDados(() => financas.compromissos(fid), [fid]);
  useEffect(() => {
    if (params.id) setAberto(params.id);
  }, [params.id]);
  const ativos = (dados ?? []).filter((c) => c.status === "ativo");
  const encerrados = (dados ?? []).filter((c) => c.status === "encerrado");

  function linha(c: Compromisso) {
    return (
      <Linha
        key={c.id}
        icone={c.status === "ativo" ? "repeat" : "checkmark-done"}
        corIcone={c.precisaValor ? "#ff9500" : c.status === "ativo" ? "#007aff" : "#8e8e93"}
        titulo={c.descricao}
        subtitulo={
          c.precisaValor
            ? "Informe o valor novo"
            : `${descreverPrazo(c)}${c.proximoVencimento ? ` · próximo ${dataBr(c.proximoVencimento)}` : ""}`
        }
        valor={reais(c.valorCentavos)}
        aoTocar={() => setAberto(c.id)}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "Compromissos",
          headerRight: () => (
            <Pressable onPress={() => setNovo(true)} hitSlop={10} accessibilityRole="button">
              <Texto variante="destaque" cor="primaria">
                Adicionar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <Grupo>
          <Linha
            icone="add-circle"
            corIcone="#007aff"
            titulo="Novo compromisso"
            subtitulo="Aluguel, internet, escola, parcelas..."
            aoTocar={() => setNovo(true)}
          />
        </Grupo>
        {carregando && !dados ? (
          <Carregando />
        ) : ativos.length + encerrados.length === 0 ? (
          <Vazio
            icone="repeat-outline"
            titulo="Nenhum compromisso"
            texto="Cadastre o que você paga: aluguel, internet, escola, financiamento. O app cria os vencimentos em “A pagar”."
          />
        ) : (
          <>
            <Grupo
              titulo="Ativos"
              rodape="Compromisso é o que você paga. Cada data a pagar aparece em “A pagar”."
              recuoSeparador={58}
            >
              {ativos.length ? ativos.map(linha) : [<Linha key="nada" titulo="Nenhum ativo" />]}
            </Grupo>
            {encerrados.length ? (
              <Grupo titulo="Encerrados" recuoSeparador={58}>
                {encerrados.map(linha)}
              </Grupo>
            ) : null}
          </>
        )}
      </Tela>
      <FormCompromisso
        visivel={novo}
        aoFechar={() => setNovo(false)}
        aoSalvar={async (d) => {
          await api(`${financas.base(fid)}/compromissos`, { corpo: d });
          setNovo(false);
          void recarregar();
        }}
      />
      <FolhaCompromisso
        fid={fid}
        id={aberto}
        aoFechar={() => setAberto(null)}
        aoMudar={() => void recarregar()}
      />
    </>
  );
}
