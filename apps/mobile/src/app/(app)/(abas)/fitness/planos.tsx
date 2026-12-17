import { somar } from "@organiza/shared/src/fitness/alimentacao";
import { Faixa, Folha, Grupo, Linha, Tela, Texto, Vazio } from "@organiza/ui";
import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CampoData, CampoLinha } from "../../../../componentes/CampoLinha";
import { AdicionarAlimento } from "../../../../componentes/fitness/AdicionarAlimento";
import { ErroApi } from "../../../../lib/api";
import { avisar, confirmar } from "../../../../lib/dialogo";
import { REFEICOES_PADRAO, fit, num, type PlanoAlimentar } from "../../../../lib/fitness";
import { dataBr, hojeIso, lerData } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Item = PlanoAlimentar["itens"][number];

export default function Planos() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { dados, erro, recarregar } = useDados(async () => {
    const [planos, perfil] = await Promise.all([fit.listar(fid, "plano"), fit.perfil(fid)]);
    return { planos, perfil: perfil.dados };
  }, [fid]);
  const refeicoes = dados?.perfil?.refeicoes?.length ? dados.perfil.refeicoes : REFEICOES_PADRAO;
  const [aberto, setAberto] = useState<{ id: string | null; dados: PlanoAlimentar } | null>(null);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Plano alimentar",
          headerRight: () => (
            <Pressable
              onPress={() => setAberto({ id: null, dados: { nome: "", itens: [] } })}
              hitSlop={10}
            >
              <Texto variante="destaque" cor="primaria">
                Criar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {dados && dados.planos.length === 0 ? (
          <Vazio
            icone="calendar-outline"
            titulo="Nenhum plano"
            texto="Monte um cardápio modelo do dia (por exemplo, o que o seu nutricionista passou) e aplique no diário com um toque."
          />
        ) : (
          <Grupo>
            {(dados?.planos ?? []).map((p) => (
              <Linha
                key={p.id}
                titulo={p.dados.nome}
                subtitulo={`${p.dados.itens.length} itens`}
                valor={`${num(somar(p.dados.itens).kcal, 0)} kcal`}
                seta
                aoTocar={() => setAberto({ id: p.id, dados: p.dados })}
              />
            ))}
          </Grupo>
        )}
      </Tela>
      <EditarPlano
        fid={fid}
        refeicoes={refeicoes}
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

function EditarPlano({
  fid,
  refeicoes,
  estado,
  aoFechar,
  aoMudar,
}: {
  fid: string;
  refeicoes: { id: string; nome: string }[];
  estado: { id: string | null; dados: PlanoAlimentar } | null;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const [nome, setNome] = useState("");
  const [itens, setItens] = useState<Item[]>([]);
  const [adicionarEm, setAdicionarEm] = useState<string | null>(null);
  const [aplicarEm, setAplicarEm] = useState(dataBr(hojeIso()));
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [atual, setAtual] = useState(estado);
  if (estado !== atual) {
    setAtual(estado);
    if (estado) {
      setNome(estado.dados.nome);
      setItens(estado.dados.itens);
      setErro(null);
    }
  }
  const total = somar(itens);

  async function salvar(): Promise<string | null> {
    if (!estado) return null;
    if (!nome.trim()) {
      setErro("Dê um nome ao plano.");
      return null;
    }
    const dados = { nome: nome.trim(), itens };
    try {
      if (estado.id) {
        await fit.salvar(fid, "plano", estado.id, dados);
        return estado.id;
      }
      return (await fit.criar(fid, "plano", dados)).id;
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
      return null;
    }
  }

  async function aplicar() {
    const data = lerData(aplicarEm);
    if (!data) return avisar("Data inválida", "Use dd/mm/aaaa.");
    if (!itens.length) return avisar("O plano está vazio");
    if (
      !(await confirmar(
        "Aplicar plano?",
        `Os ${itens.length} itens entram no diário de ${dataBr(data)}.`,
        "Aplicar",
      ))
    )
      return;
    setOcupado(true);
    try {
      if (!(await salvar())) return;
      for (const i of itens) await fit.criar(fid, "diario", i, data);
      avisar("Plano aplicado", `Confira em Dieta → ${dataBr(data)}.`);
      aoMudar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <Folha
        visivel={!!estado && !adicionarEm}
        aoFechar={aoFechar}
        titulo={estado?.id ? "Plano" : "Novo plano"}
        acaoTitulo="Salvar"
        aoAcao={async () => {
          if (await salvar()) aoMudar();
        }}
      >
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <Grupo
          rodape={`Total: ${num(total.kcal, 0)} kcal · P ${num(total.proteinaG)} g · C ${num(total.carboidratoG)} g · G ${num(total.gorduraG)} g`}
        >
          <CampoLinha rotulo="Nome" value={nome} onChangeText={setNome} maxLength={60} />
        </Grupo>
        {refeicoes.map((r) => {
          const daRefeicao = itens.map((i, k) => ({ i, k })).filter(({ i }) => i.refeicao === r.id);
          return (
            <Grupo key={r.id} titulo={r.nome}>
              {daRefeicao.map(({ i, k }) => (
                <Linha
                  key={k}
                  titulo={i.nome}
                  subtitulo={`${num(i.gramas, 0)} g`}
                  valor={`${num(i.kcal, 0)} kcal`}
                  aoTocar={async () => {
                    if (await confirmar("Remover item?", i.nome, "Remover", true))
                      setItens((l) => l.filter((_, j) => j !== k));
                  }}
                />
              ))}
              <Linha icone="add-circle" titulo="Adicionar" aoTocar={() => setAdicionarEm(r.id)} />
            </Grupo>
          );
        })}
        <Grupo titulo="Aplicar no diário">
          <CampoData rotulo="Dia" valor={aplicarEm} aoMudar={setAplicarEm} />
          <Linha
            icone="checkmark-circle"
            titulo={ocupado ? "Aplicando…" : "Aplicar plano neste dia"}
            desativada={ocupado}
            aoTocar={() => void aplicar()}
          />
        </Grupo>
        {estado?.id ? (
          <Grupo>
            <Linha
              titulo="Excluir plano"
              destrutiva
              aoTocar={async () => {
                if (!(await confirmar("Excluir plano?", "O diário não muda.", "Excluir", true)))
                  return;
                await fit.excluir(fid, "plano", estado.id!);
                aoMudar();
              }}
            />
          </Grupo>
        ) : null}
        <View style={{ height: 24 }} />
      </Folha>
      <AdicionarAlimento
        visivel={!!adicionarEm}
        fid={fid}
        titulo="Adicionar ao plano"
        recentes={[]}
        favoritos={[]}
        aoFechar={() => setAdicionarEm(null)}
        aoEscolher={(item) => {
          setItens((l) => [...l, { ...item, refeicao: adicionarEm! }]);
          setAdicionarEm(null);
        }}
      />
    </>
  );
}
