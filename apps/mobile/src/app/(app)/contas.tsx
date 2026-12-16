import {
  Botao,
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Interruptor,
  Linha,
  Texto,
  Tela,
  useTema,
} from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha, CampoValor } from "../../componentes/CampoLinha";
import { Seletor } from "../../componentes/Seletor";
import { api, ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import {
  CORES_BANCO,
  financas,
  NOMES_BANCO,
  NOMES_TIPO_CONTA,
  type Banco,
  type Conta,
  type TipoConta,
} from "../../lib/financas";
import { mascaraCentavos, lerReais, paraCampo, reais } from "../../lib/formato";
import { recarregarCadastros } from "../../lib/useCadastros";
import { useSessao } from "../../lib/sessao";
import { useDados } from "../../lib/useDados";

type Membro = { id: string; nome: string };

export default function Contas() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [editando, setEditando] = useState<Conta | "nova" | null>(null);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => financas.contas(fid),
    [fid],
  );

  const contas = (dados ?? []).filter((c) => c.tipo !== "cartao_credito");
  const cartoes = (dados ?? []).filter((c) => c.tipo === "cartao_credito");
  const atualizar = async () => {
    setEditando(null);
    await recarregar();
    await recarregarCadastros(fid);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Contas e cartões",
          headerRight: () => (
            <Pressable onPress={() => setEditando("nova")} hitSlop={10} accessibilityRole="button">
              <Texto variante="destaque" cor="primaria">
                Adicionar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo recarregando={recarregando} aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          <>
            <Grupo
              titulo="Contas"
              rodape="Saldo = saldo inicial + lançamentos confirmados."
              recuoSeparador={58}
            >
              {contas.length ? (
                contas.map((c) => (
                  <Linha
                    key={c.id}
                    icone="wallet"
                    corIcone={CORES_BANCO[c.banco]}
                    titulo={c.nome}
                    subtitulo={`${NOMES_TIPO_CONTA[c.tipo]}${c.conjunta ? " · conjunta" : ""}`}
                    valor={reais(c.saldoCentavos)}
                    corValor={(c.saldoCentavos ?? 0) < 0 ? cor.perigo : undefined}
                    aoTocar={() => setEditando(c)}
                  />
                ))
              ) : (
                <Linha
                  titulo="Nenhuma conta ainda"
                  icone="add-circle"
                  corIcone="#34c759"
                  aoTocar={() => setEditando("nova")}
                />
              )}
            </Grupo>
            <Grupo
              titulo="Cartões de crédito"
              rodape="Compra no cartão conta como gasto no mês da compra. A fatura aparece em A pagar."
              recuoSeparador={58}
            >
              {cartoes.length ? (
                cartoes.map((c) => (
                  <Linha
                    key={c.id}
                    icone="card"
                    corIcone={CORES_BANCO[c.banco]}
                    titulo={c.nome}
                    subtitulo={
                      c.limiteCentavos
                        ? `Usado no mês ${reais(c.usadoNoMesCentavos ?? 0)} de ${reais(c.limiteCentavos)}`
                        : `Usado no mês ${reais(c.usadoNoMesCentavos ?? 0)}`
                    }
                    aoTocar={c.parcial ? undefined : () => setEditando(c)}
                  />
                ))
              ) : (
                <Linha titulo="Nenhum cartão" />
              )}
            </Grupo>
          </>
        )}
      </Tela>
      <FormConta
        fid={fid}
        conta={editando === "nova" ? null : editando}
        visivel={editando !== null}
        aoFechar={() => setEditando(null)}
        aoConcluir={atualizar}
      />
    </>
  );
}

function FormConta({
  fid,
  conta,
  visivel,
  aoFechar,
  aoConcluir,
}: {
  fid: string;
  conta: Conta | null;
  visivel: boolean;
  aoFechar: () => void;
  aoConcluir: () => Promise<void>;
}) {
  const { ehAdmin } = useSessao();
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoConta>("corrente");
  const [banco, setBanco] = useState<Banco>("nubank");
  const [saldo, setSaldo] = useState("");
  const [conjunta, setConjunta] = useState(false);
  const [limite, setLimite] = useState("");
  const [fechamento, setFechamento] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [repasses, setRepasses] = useState<Record<string, string>>({});
  const [membros, setMembros] = useState<Membro[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cartao = tipo === "cartao_credito";

  useEffect(() => {
    if (!visivel) return;
    setNome(conta?.nome ?? "");
    setTipo(conta?.tipo ?? "corrente");
    setBanco(conta?.banco ?? "nubank");
    setSaldo(conta ? paraCampo(conta.saldoInicialCentavos) : "");
    setConjunta(conta?.conjunta ?? false);
    setLimite(paraCampo(conta?.limiteCentavos ?? null));
    setFechamento(conta?.diaFechamento ? String(conta.diaFechamento) : "");
    setVencimento(conta?.diaVencimento ? String(conta.diaVencimento) : "");
    setRepasses(
      Object.fromEntries(
        (conta?.repasses ?? []).map((r) => [r.membroId, paraCampo(r.limiteCentavos)]),
      ),
    );
    setErro(null);
    void api<Membro[]>(`/api/familias/${fid}/membros`)
      .then(setMembros)
      .catch(() => setMembros([]));
  }, [visivel, conta, fid]);

  async function salvar() {
    if (!nome.trim()) return setErro("Dê um nome (ex.: Nubank Robson).");
    const corpo = {
      nome: nome.trim(),
      tipo,
      banco,
      conjunta,
      saldoInicialCentavos: cartao ? 0 : (lerReais(saldo) ?? 0),
      ...(cartao
        ? {
            limiteCentavos: lerReais(limite),
            diaFechamento: Number(fechamento) || null,
            diaVencimento: Number(vencimento) || null,
          }
        : {}),
    };
    setOcupado(true);
    setErro(null);
    try {
      const salva = conta
        ? await api<Conta>(`${financas.base(fid)}/contas/${conta.id}`, { metodo: "PATCH", corpo })
        : await api<Conta>(`${financas.base(fid)}/contas`, { corpo });
      const lista = Object.entries(repasses)
        .filter(([, v]) => v.trim())
        .map(([membroId, v]) => ({ membroId, limiteCentavos: lerReais(v) ?? 0 }));
      if (cartao && salva?.id && (lista.length || (conta?.repasses.length ?? 0) > 0)) {
        await api(`${financas.base(fid)}/contas/${salva.id}/repasses`, {
          metodo: "PUT",
          corpo: lista,
        });
      }
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setOcupado(false);
    }
  }

  async function excluir() {
    if (
      !conta ||
      !(await confirmar(
        "Excluir conta",
        `"${conta.nome}" some das listas. Os lançamentos antigos continuam.`,
        "Excluir",
        true,
      ))
    )
      return;
    setOcupado(true);
    try {
      await api(`${financas.base(fid)}/contas/${conta.id}`, { metodo: "DELETE" });
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={conta ? "Editar" : "Nova conta ou cartão"}
      acaoTitulo={ocupado ? "..." : "Salvar"}
      aoAcao={salvar}
      acaoDesativada={ocupado}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha
          rotulo="Nome"
          value={nome}
          onChangeText={setNome}
          placeholder="Ex.: Nubank Robson"
        />
        <Seletor<TipoConta>
          rotulo="Tipo"
          valor={tipo}
          aoMudar={(v) => v && setTipo(v)}
          opcoes={(Object.keys(NOMES_TIPO_CONTA) as TipoConta[]).map((t) => ({
            valor: t,
            rotulo: NOMES_TIPO_CONTA[t],
          }))}
        />
        <Seletor<Banco>
          rotulo="Banco"
          valor={banco}
          aoMudar={(v) => v && setBanco(v)}
          opcoes={(Object.keys(NOMES_BANCO) as Banco[]).map((b) => ({
            valor: b,
            rotulo: NOMES_BANCO[b],
          }))}
        />
        {ehAdmin ? (
          <Linha
            titulo="Conjunta (todos usam)"
            direita={<Interruptor valor={conjunta} aoMudar={setConjunta} />}
          />
        ) : null}
      </Grupo>
      {!cartao ? (
        <>
          <Texto variante="nota" cor="suave" style={{ marginHorizontal: 32, marginTop: 20 }}>
            SALDO INICIAL
          </Texto>
          <CampoValor valor={saldo} aoMudar={setSaldo} permitirNegativo />
        </>
      ) : (
        <>
          <Grupo titulo="Cartão">
            <CampoLinha
              rotulo="Limite (R$)"
              value={limite}
              onChangeText={(t) => setLimite(mascaraCentavos(t))}
              keyboardType="number-pad"
              placeholder="Opcional"
            />
            <CampoLinha
              rotulo="Dia que fecha"
              value={fechamento}
              onChangeText={(t) => setFechamento(t.replace(/\D/g, "").slice(0, 2))}
              keyboardType="number-pad"
              placeholder="Ex.: 3"
            />
            <CampoLinha
              rotulo="Dia que vence"
              value={vencimento}
              onChangeText={(t) => setVencimento(t.replace(/\D/g, "").slice(0, 2))}
              keyboardType="number-pad"
              placeholder="Ex.: 10"
            />
          </Grupo>
          {membros.length > 1 ? (
            <Grupo
              titulo="Repassar para"
              rodape="Quem recebe o cartão usa até o limite por mês. Estourar gera alerta para a pessoa e para o administrador, sem bloquear."
            >
              {membros.map((m) => (
                <CampoLinha
                  key={m.id}
                  rotulo={m.nome.split(" ")[0] ?? m.nome}
                  value={repasses[m.id] ?? ""}
                  onChangeText={(t) => setRepasses((r) => ({ ...r, [m.id]: mascaraCentavos(t) }))}
                  keyboardType="number-pad"
                  placeholder="Limite R$"
                />
              ))}
            </Grupo>
          ) : null}
        </>
      )}
      {conta ? (
        <View style={{ margin: 16, marginTop: 24 }}>
          <Botao titulo="Excluir" estilo="perigo" aoTocar={excluir} desativado={ocupado} />
        </View>
      ) : null}
    </Folha>
  );
}
