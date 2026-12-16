import {
  Carregando,
  Colunas,
  Faixa,
  Grupo,
  Linha,
  Segmentos,
  Tela,
  Texto,
  Vazio,
  useTema,
} from "@organiza/ui";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { BotaoMais } from "../../../componentes/BotaoMais";
import { corpoLancamento, FormLancamento } from "../../../componentes/FormLancamento";
import { SeletorMes } from "../../../componentes/SeletorMes";
import { api } from "../../../lib/api";
import { atualizarContagem } from "../../../lib/contagem";
import { financas, type Totais } from "../../../lib/financas";
import { mesAtual, reais } from "../../../lib/formato";
import { useSessao } from "../../../lib/sessao";
import { useCadastros } from "../../../lib/useCadastros";
import { useDados } from "../../../lib/useDados";

export default function Inicio() {
  const { familia, eu } = useSessao();
  const { cor, escuro } = useTema();
  const { categorias } = useCadastros();
  const [mes, setMes] = useState(mesAtual());
  const [visao, setVisao] = useState<"familia" | "individual">("familia");
  const [novo, setNovo] = useState(false);
  const fid = familia?.id ?? "";
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => (fid ? financas.resumo(fid, mes) : Promise.resolve(null)),
    [fid, mes],
  );

  if (!familia) {
    return (
      <Tela titulo="Início">
        <Vazio
          icone={eu?.eDev ? "construct-outline" : "people-outline"}
          titulo={eu?.eDev ? "Conta de suporte" : "Sem família"}
          texto={
            eu?.eDev
              ? "Crie famílias e acompanhe a auditoria no Painel de suporte (Ajustes)."
              : "Peça ao administrador para cadastrar você numa família."
          }
        />
      </Tela>
    );
  }

  const t: Totais | undefined = dados ? dados[visao] : undefined;
  const saldoTotal = (dados?.contas ?? [])
    .filter((c) => c.tipo !== "cartao_credito")
    .reduce((s, c) => s + c.saldoCentavos, 0);
  const gastos = (t?.porCategoria ?? []).filter((c) => c.tipo === "despesa");
  const maiorCategoria = Math.max(1, ...gastos.map((c) => c.totalCentavos));
  const nomeCategoria = (id: string | null) =>
    categorias.find((c) => c.id === id)?.nome ?? "Sem categoria";

  return (
    <Tela
      titulo="Início"
      acao={<BotaoMais aoTocar={() => setNovo(true)} rotulo="Novo lançamento" />}
      recarregando={recarregando}
      aoRecarregar={recarregar}
    >
      <SeletorMes mes={mes} aoMudar={setMes} />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : dados && t ? (
        <>
          <View style={[estilos.cartao, { backgroundColor: escuro ? "#2456d6" : cor.primaria }]}>
            <Texto variante="nota" style={estilos.claro}>
              Saldo nas contas
            </Texto>
            <Texto variante="titulo1" style={[estilos.claro, { fontVariant: ["tabular-nums"] }]}>
              {reais(saldoTotal)}
            </Texto>
            <View style={estilos.duas}>
              <View style={{ flex: 1 }}>
                <Texto variante="nota" style={estilos.claroSuave}>
                  Entradas
                </Texto>
                <Texto variante="destaque" style={estilos.claro}>
                  {reais(t.entradasCentavos)}
                </Texto>
              </View>
              <View style={{ flex: 1 }}>
                <Texto variante="nota" style={estilos.claroSuave}>
                  Saídas
                </Texto>
                <Texto variante="destaque" style={estilos.claro}>
                  {reais(t.saidasCentavos)}
                </Texto>
              </View>
            </View>
          </View>

          <View style={{ marginTop: 16 }}>
            <Segmentos
              opcoes={[
                { valor: "familia", rotulo: "Família" },
                { valor: "individual", rotulo: "Meus individuais" },
              ]}
              valor={visao}
              aoMudar={setVisao}
            />
          </View>

          <Colunas minima={380}>
            {dados.atrasadas.quantidade > 0 || dados.aPagar.quantidade > 0 ? (
              <Grupo titulo="Contas">
                {dados.atrasadas.quantidade > 0 ? (
                  <Linha
                    icone="alert-circle"
                    corIcone="#ff3b30"
                    titulo={`${dados.atrasadas.quantidade} atrasada(s)`}
                    valor={reais(dados.atrasadas.totalCentavos)}
                    corValor={cor.perigo}
                    aoTocar={() => router.push("/financas/pagar")}
                  />
                ) : null}
                {dados.aPagar.quantidade > 0 ? (
                  <Linha
                    icone="calendar"
                    corIcone="#ff9500"
                    titulo={`${dados.aPagar.quantidade} a pagar no mês`}
                    subtitulo={
                      dados.aPagar.semValor
                        ? `${dados.aPagar.semValor} com valor a definir`
                        : undefined
                    }
                    valor={reais(dados.aPagar.totalCentavos)}
                    aoTocar={() => router.push("/financas/pagar")}
                  />
                ) : null}
                {dados.faturas.map((f) => (
                  <Linha
                    key={f.contaId}
                    icone="card"
                    corIcone="#5856d6"
                    titulo={`Fatura ${f.nome}`}
                    valor={reais(f.totalCentavos)}
                    aoTocar={() => router.push("/financas/pagar")}
                  />
                ))}
              </Grupo>
            ) : null}

            <Grupo titulo="Gastos por categoria">
              {gastos.length === 0 ? (
                <Linha titulo="Nenhum gasto neste mês" />
              ) : (
                gastos
                  .slice()
                  .sort((a, b) => b.totalCentavos - a.totalCentavos)
                  .map((c) => (
                    <View key={c.categoriaId ?? "sem"} style={estilos.categoria}>
                      <View style={estilos.categoriaTopo}>
                        <Texto style={{ flex: 1 }} numberOfLines={1}>
                          {nomeCategoria(c.categoriaId)}
                        </Texto>
                        <Texto cor="suave" style={{ fontVariant: ["tabular-nums"] }}>
                          {reais(c.totalCentavos)}
                        </Texto>
                      </View>
                      <View style={[estilos.trilho, { backgroundColor: cor.superficie2 }]}>
                        <View
                          style={[
                            estilos.barra,
                            {
                              width: `${Math.max(3, (c.totalCentavos / maiorCategoria) * 100)}%`,
                              backgroundColor: cor.primaria,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))
              )}
            </Grupo>

            <Grupo titulo="Contas e cartões">
              {dados.contas.length === 0 ? (
                <Linha
                  titulo="Cadastre suas contas"
                  icone="add-circle"
                  corIcone="#34c759"
                  aoTocar={() => router.push("/contas")}
                />
              ) : (
                dados.contas.map((c) => (
                  <Linha
                    key={c.id}
                    titulo={c.nome}
                    valor={reais(c.saldoCentavos)}
                    corValor={c.saldoCentavos < 0 ? cor.perigo : undefined}
                    aoTocar={() => router.push("/contas")}
                  />
                ))
              )}
            </Grupo>
          </Colunas>
        </>
      ) : null}

      <FormLancamento
        visivel={novo}
        titulo="Novo lançamento"
        aoFechar={() => setNovo(false)}
        aoSalvar={async (d) => {
          await api(`${financas.base(fid)}/lancamentos`, {
            corpo: { ...corpoLancamento(d), origem: "manual" },
          });
          setNovo(false);
          atualizarContagem();
          void recarregar();
        }}
      />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { marginHorizontal: 16, marginTop: 16, borderRadius: 16, padding: 18, gap: 4 },
  claro: { color: "#fff" },
  claroSuave: { color: "rgba(255,255,255,0.8)" },
  duas: { flexDirection: "row", marginTop: 12, gap: 12 },
  categoria: { paddingHorizontal: 16, paddingVertical: 10, gap: 6 },
  categoriaTopo: { flexDirection: "row", alignItems: "center", gap: 8 },
  trilho: { height: 6, borderRadius: 3, overflow: "hidden" },
  barra: { height: 6, borderRadius: 3 },
});
