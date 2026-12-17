import { resumoReceita } from "@organiza/shared/src/fitness/alimentacao";
import { Faixa, Folha, Grupo, Linha, Tela, Texto, Vazio } from "@organiza/ui";
import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { AdicionarAlimento } from "../../../../componentes/fitness/AdicionarAlimento";
import { ErroApi } from "../../../../lib/api";
import { confirmar } from "../../../../lib/dialogo";
import { fit, lerNum, num, type ItemComida, type Receita } from "../../../../lib/fitness";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

export default function Receitas() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { dados, erro, recarregar } = useDados(() => fit.listar(fid, "receita"), [fid]);
  const [aberta, setAberta] = useState<{ id: string | null; dados: Receita } | null>(null);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Receitas",
          headerRight: () => (
            <Pressable
              onPress={() =>
                setAberta({ id: null, dados: { nome: "", porcoes: 1, ingredientes: [] } })
              }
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
        {dados && dados.length === 0 ? (
          <Vazio
            icone="restaurant-outline"
            titulo="Nenhuma receita"
            texto="Cadastre o que você cozinha: o app soma os ingredientes e divide pelas porções. Depois é só adicionar a porção no diário."
          />
        ) : (
          <Grupo>
            {(dados ?? []).map((r) => {
              const res = resumoReceita(r.dados);
              return (
                <Linha
                  key={r.id}
                  titulo={r.dados.nome}
                  subtitulo={`${num(r.dados.porcoes)} porções de ${num(res.gramasPorcao, 0)} g`}
                  valor={`${num(res.porcao.kcal, 0)} kcal`}
                  seta
                  aoTocar={() => setAberta({ id: r.id, dados: r.dados })}
                />
              );
            })}
          </Grupo>
        )}
      </Tela>
      <EditarReceita
        fid={fid}
        estado={aberta}
        aoFechar={() => setAberta(null)}
        aoMudar={() => {
          setAberta(null);
          void recarregar();
        }}
      />
    </>
  );
}

function EditarReceita({
  fid,
  estado,
  aoFechar,
  aoMudar,
}: {
  fid: string;
  estado: { id: string | null; dados: Receita } | null;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const [nome, setNome] = useState("");
  const [porcoes, setPorcoes] = useState("1");
  const [ingredientes, setIngredientes] = useState<ItemComida[]>([]);
  const [preparo, setPreparo] = useState("");
  const [adicionando, setAdicionando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [atual, setAtual] = useState(estado);
  if (estado !== atual) {
    setAtual(estado);
    if (estado) {
      setNome(estado.dados.nome);
      setPorcoes(String(estado.dados.porcoes).replace(".", ","));
      setIngredientes(estado.dados.ingredientes);
      setPreparo(estado.dados.preparo ?? "");
      setErro(null);
    }
  }
  const p = lerNum(porcoes) ?? 0;
  const res = resumoReceita({ porcoes: p || 1, ingredientes });

  async function salvar() {
    if (!estado) return;
    if (!nome.trim()) return setErro("Dê um nome à receita.");
    if (!(p >= 0.5 && p <= 100)) return setErro("Porções: de 0,5 a 100.");
    if (!ingredientes.length) return setErro("Adicione ao menos um ingrediente.");
    const dados: Receita = {
      nome: nome.trim(),
      porcoes: p,
      ingredientes,
      preparo: preparo.trim() || null,
    };
    try {
      if (estado.id) await fit.salvar(fid, "receita", estado.id, dados);
      else await fit.criar(fid, "receita", dados);
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    }
  }

  return (
    <>
      <Folha
        visivel={!!estado && !adicionando}
        aoFechar={aoFechar}
        titulo={estado?.id ? "Receita" : "Nova receita"}
        acaoTitulo="Salvar"
        aoAcao={() => void salvar()}
      >
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <Grupo>
          <CampoLinha rotulo="Nome" value={nome} onChangeText={setNome} maxLength={120} />
          <CampoLinha
            rotulo="Rende (porções)"
            value={porcoes}
            onChangeText={setPorcoes}
            keyboardType="decimal-pad"
          />
        </Grupo>
        <Grupo titulo="Ingredientes" rodape="Toque num ingrediente para removê-lo.">
          {ingredientes.map((i, k) => (
            <Linha
              key={k}
              titulo={i.nome}
              subtitulo={`${num(i.gramas, 0)} g`}
              valor={`${num(i.kcal, 0)} kcal`}
              aoTocar={async () => {
                if (await confirmar("Remover ingrediente?", i.nome, "Remover", true))
                  setIngredientes((l) => l.filter((_, j) => j !== k));
              }}
            />
          ))}
          <Linha
            icone="add-circle"
            titulo="Adicionar ingrediente"
            aoTocar={() => setAdicionando(true)}
          />
        </Grupo>
        {ingredientes.length ? (
          <Grupo titulo={`Por porção (${num(res.gramasPorcao, 0)} g)`}>
            <Linha titulo="Calorias" valor={`${num(res.porcao.kcal, 0)} kcal`} />
            <Linha titulo="Proteína" valor={`${num(res.porcao.proteinaG)} g`} />
            <Linha titulo="Carboidrato" valor={`${num(res.porcao.carboidratoG)} g`} />
            <Linha titulo="Gordura" valor={`${num(res.porcao.gorduraG)} g`} />
            <Linha titulo="Receita inteira" valor={`${num(res.total.kcal, 0)} kcal`} />
          </Grupo>
        ) : null}
        <Grupo titulo="Modo de preparo (opcional)">
          <CampoLinha
            rotulo="Preparo"
            value={preparo}
            onChangeText={setPreparo}
            multiline
            maxLength={5000}
          />
        </Grupo>
        {estado?.id ? (
          <Grupo>
            <Linha
              titulo="Excluir receita"
              destrutiva
              aoTocar={async () => {
                if (
                  !(await confirmar(
                    "Excluir receita?",
                    "O que já está no diário continua.",
                    "Excluir",
                    true,
                  ))
                )
                  return;
                await fit.excluir(fid, "receita", estado.id!);
                aoMudar();
              }}
            />
          </Grupo>
        ) : null}
        <View style={{ height: 24 }} />
      </Folha>
      <AdicionarAlimento
        visivel={adicionando}
        fid={fid}
        titulo="Ingrediente"
        recentes={[]}
        favoritos={[]}
        semReceitas
        aoFechar={() => setAdicionando(false)}
        aoEscolher={(item) => {
          setIngredientes((l) => [...l, item]);
          setAdicionando(false);
        }}
      />
    </>
  );
}
