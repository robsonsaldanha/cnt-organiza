import { SeletorFinancas } from "../../../../componentes/SeletorFinancas";
import { Botao, Carregando, Faixa, Grupo, Linha, Tela, Vazio, useTema } from "@organiza/ui";
import { useState } from "react";
import { View } from "react-native";
import { corpoLancamento, FormLancamento } from "../../../../componentes/FormLancamento";
import { api } from "../../../../lib/api";
import { atualizarContagem } from "../../../../lib/contagem";
import { CORES_BANCO, financas, NOMES_BANCO, type Sugestao } from "../../../../lib/financas";
import { dataBr, reais } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

/** Sugestões vindas das notificações dos bancos. Nada vira lançamento sem alguém salvar. */
export default function Confirmar() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [aberta, setAberta] = useState<Sugestao | null>(null);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => financas.sugestoes(fid),
    [fid],
  );

  async function concluir() {
    setAberta(null);
    atualizarContagem();
    await recarregar();
  }

  const inicial = aberta
    ? {
        tipo: aberta.tipo,
        valorCentavos: aberta.valorCentavos,
        data: aberta.dataHora.slice(0, 10),
        descricao: aberta.estabelecimento,
        favorecido: aberta.estabelecimento,
        contaId: aberta.contaId,
        metodo: aberta.metodo ?? null,
        escopo: "familia" as const,
      }
    : null;

  return (
    <Tela titulo="A confirmar" recarregando={recarregando} aoRecarregar={recarregar}>
      <SeletorFinancas atual="confirmar" />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : (dados ?? []).length === 0 ? (
        <Vazio
          icone="checkmark-done-circle-outline"
          titulo="Tudo confirmado"
          texto="Gastos e recebimentos lidos das notificações dos bancos aparecem aqui para você revisar e salvar."
        />
      ) : (
        <Grupo rodape="Toque para revisar. Tudo é editável antes de salvar." recuoSeparador={58}>
          {(dados ?? []).map((s) => (
            <Linha
              key={s.id}
              icone={s.tipo === "receita" ? "arrow-down" : "arrow-up"}
              corIcone={CORES_BANCO[s.banco]}
              titulo={s.estabelecimento ?? (s.tipo === "receita" ? "Recebimento" : "Gasto")}
              subtitulo={`${NOMES_BANCO[s.banco]} · ${dataBr(s.dataHora)} ${s.dataHora.slice(11, 16)}`}
              valor={`${s.tipo === "receita" ? "+" : "−"} ${reais(s.valorCentavos)}`}
              corValor={s.tipo === "receita" ? cor.sucesso : cor.texto}
              aoTocar={() => setAberta(s)}
            />
          ))}
        </Grupo>
      )}

      <FormLancamento
        visivel={!!aberta}
        titulo="Confirmar"
        inicial={inicial}
        permitirParcelas={false}
        aoFechar={() => setAberta(null)}
        topo={
          aberta?.contaPagarProvavel ? (
            <View style={{ gap: 8, marginBottom: 8 }}>
              <Faixa
                texto={`Parece o pagamento de "${aberta.contaPagarProvavel.descricao}" (vence ${dataBr(aberta.contaPagarProvavel.vencimento)}).`}
                tom="info"
              />
              <View style={{ marginHorizontal: 16 }}>
                <Botao
                  titulo="Marcar essa conta como paga"
                  estilo="tingido"
                  aoTocar={async () => {
                    await api(`${financas.base(fid)}/sugestoes/${aberta.id}/confirmar`, {
                      corpo: { contaPagarId: aberta.contaPagarProvavel!.id },
                    });
                    await concluir();
                  }}
                />
              </View>
            </View>
          ) : null
        }
        aoSalvar={async (d) => {
          await api(`${financas.base(fid)}/sugestoes/${aberta!.id}/confirmar`, {
            corpo: corpoLancamento(d),
          });
          await concluir();
        }}
        aoDescartar={async () => {
          await api(`${financas.base(fid)}/sugestoes/${aberta!.id}/descartar`, { metodo: "POST" });
          await concluir();
        }}
      />
    </Tela>
  );
}
