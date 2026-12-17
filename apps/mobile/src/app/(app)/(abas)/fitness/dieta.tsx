import { somar } from "@organiza/shared/src/fitness/alimentacao";
import { Carregando, Faixa, Folha, Grupo, Linha, Tela, Texto, useTema } from "@organiza/ui";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { CampoData, CampoLinha } from "../../../../componentes/CampoLinha";
import {
  AdicionarAlimento,
  deItem,
  Quantidade,
} from "../../../../componentes/fitness/AdicionarAlimento";
import {
  Anel,
  AvisoSaude,
  BarraMeta,
  Cartao,
  CORES_FIT,
  SeletorFitness,
} from "../../../../componentes/fitness/Visuais";
import { avisar, confirmar } from "../../../../lib/dialogo";
import {
  FONTE_TACO,
  REFEICOES_PADRAO,
  fit,
  metasDoDia,
  num,
  type Diario,
  type Perfil,
  type RefAlimento,
  type Refeicao,
  type Registro,
  somarDias,
} from "../../../../lib/fitness";
import { dataBr, hojeIso, lerData } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

function rotuloData(data: string): string {
  const hoje = hojeIso();
  if (data === hoje) return "Hoje";
  if (data === somarDias(hoje, -1)) return "Ontem";
  if (data === somarDias(hoje, 1)) return "Amanhã";
  return dataBr(data);
}

export default function FitnessDieta() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { cor } = useTema();
  const [data, setData] = useState(hojeIso());
  const [adicionarEm, setAdicionarEm] = useState<string | null>(null);
  const [editando, setEditando] = useState<Registro<Diario> | null>(null);
  const [copiarPara, setCopiarPara] = useState<string | null>(null);
  const [configurar, setConfigurar] = useState(false);
  const { dados, erro, carregando, recarregar, setDados } = useDados(async () => {
    const [perfil, medidas, diario, sessoes, recentes] = await Promise.all([
      fit.perfil(fid),
      fit.listar(fid, "medida"),
      fit.listar(fid, "diario", data, data),
      fit.listar(fid, "sessao", data, data),
      fit.listar(fid, "diario", somarDias(hojeIso(), -30), hojeIso()),
    ]);
    return { perfil: perfil.dados, medidas, diario, sessoes, recentes };
  }, [fid, data]);

  const perfil = dados?.perfil ?? null;
  const refeicoes: Refeicao[] = perfil?.refeicoes?.length ? perfil.refeicoes : REFEICOES_PADRAO;
  const diario = useMemo(() => dados?.diario ?? [], [dados?.diario]);
  const total = somar(diario.map((d) => d.dados));

  async function salvarPerfil(p: Perfil) {
    await fit.salvarPerfil(fid, p);
    if (dados) setDados({ ...dados, perfil: p });
  }

  async function favoritar(ref: RefAlimento, favorito: boolean) {
    if (!perfil) return;
    const atuais = perfil.favoritos ?? [];
    const sem = atuais.filter((f) => !(f.fonte === ref.fonte && f.id === ref.id));
    await salvarPerfil({ ...perfil, favoritos: favorito ? [...sem, ref] : sem });
  }

  if (carregando && !dados)
    return (
      <Tela titulo="Fitness">
        <SeletorFitness atual="dieta" />
        <Carregando />
      </Tela>
    );

  const metas = perfil
    ? metasDoDia(perfil, dados?.medidas ?? [], dados?.sessoes ?? [], data)
    : null;

  return (
    <Tela titulo="Fitness" aoRecarregar={recarregar}>
      <SeletorFitness atual="dieta" />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginHorizontal: 16,
          marginTop: 4,
        }}
      >
        <Pressable
          onPress={() => setData(somarDias(data, -1))}
          hitSlop={12}
          accessibilityLabel="Dia anterior"
        >
          <Texto variante="titulo3" cor="primaria">
            ‹
          </Texto>
        </Pressable>
        <Pressable onPress={() => setData(hojeIso())} accessibilityLabel="Voltar para hoje">
          <Texto variante="destaque">{rotuloData(data)}</Texto>
        </Pressable>
        <Pressable
          onPress={() => setData(somarDias(data, 1))}
          hitSlop={12}
          accessibilityLabel="Próximo dia"
        >
          <Texto variante="titulo3" cor="primaria">
            ›
          </Texto>
        </Pressable>
      </View>

      {metas ? (
        <Cartao style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <Anel
            fracao={metas.metaKcal ? total.kcal / metas.metaKcal : 0}
            cor={CORES_FIT.kcal}
            tamanho={96}
            espessura={10}
          >
            <Texto variante="destaque" style={{ fontVariant: ["tabular-nums"] }}>
              {num(total.kcal, 0)}
            </Texto>
            <Texto variante="legenda" cor="suave">
              de {num(metas.metaKcal, 0)}
            </Texto>
          </Anel>
          <View style={{ flex: 1, gap: 8 }}>
            <BarraMeta
              rotulo="Proteína"
              valor={total.proteinaG}
              meta={metas.proteinaG}
              unidade="g"
              cor={CORES_FIT.proteina}
            />
            <BarraMeta
              rotulo="Carboidrato"
              valor={total.carboidratoG}
              meta={metas.carboidratoG}
              unidade="g"
              cor={CORES_FIT.carboidrato}
            />
            <BarraMeta
              rotulo="Gordura"
              valor={total.gorduraG}
              meta={metas.gorduraG}
              unidade="g"
              cor={CORES_FIT.gordura}
            />
          </View>
        </Cartao>
      ) : (
        <Faixa texto="Preencha o perfil na aba Hoje para ver as metas do dia." tom="info" />
      )}

      {refeicoes.map((r) => {
        const itens = diario.filter((d) => d.dados.refeicao === r.id);
        const kcal = itens.reduce((s, i) => s + i.dados.kcal, 0);
        return (
          <Grupo key={r.id} titulo={`${r.nome}${itens.length ? ` · ${num(kcal, 0)} kcal` : ""}`}>
            {itens.map((i) => (
              <Linha
                key={i.id}
                titulo={i.dados.nome}
                subtitulo={
                  i.dados.medida
                    ? `${num(i.dados.medida.quantidade, 2)} ${i.dados.medida.nome} (${num(i.dados.gramas, 0)} g)`
                    : `${num(i.dados.gramas, 0)} g`
                }
                valor={`${num(i.dados.kcal, 0)} kcal`}
                aoTocar={() => setEditando(i)}
              />
            ))}
            <Linha
              icone="add-circle"
              titulo="Adicionar alimento"
              aoTocar={() => setAdicionarEm(r.id)}
            />
            <Linha
              icone="copy-outline"
              corIcone={cor.textoSuave}
              titulo="Copiar de outro dia"
              aoTocar={() => setCopiarPara(r.id)}
            />
          </Grupo>
        );
      })}

      <Grupo titulo="Resumo do dia">
        <Linha titulo="Calorias" valor={`${num(total.kcal, 0)} kcal`} />
        <Linha titulo="Fibra" valor={`${num(total.fibraG)} g`} />
        <Linha titulo="Sódio" valor={`${num(total.sodioMg, 0)} mg`} />
      </Grupo>

      <Grupo>
        <Linha
          icone="restaurant"
          corIcone="#FF9500"
          titulo="Receitas"
          seta
          aoTocar={() => router.push("/fitness/receitas")}
        />
        <Linha
          icone="calendar"
          corIcone="#5856D6"
          titulo="Plano alimentar"
          seta
          aoTocar={() => router.push("/fitness/planos")}
        />
        <Linha
          icone="nutrition"
          corIcone="#34C759"
          titulo="Meus alimentos"
          seta
          aoTocar={() => router.push("/fitness/alimentos")}
        />
        <Linha
          icone="list"
          corIcone={cor.textoSuave}
          titulo="Refeições do dia"
          seta
          aoTocar={() => setConfigurar(true)}
        />
      </Grupo>
      <Texto variante="legenda" cor="suave" style={{ marginHorizontal: 20, marginTop: 12 }}>
        {FONTE_TACO}
      </Texto>
      <AvisoSaude />

      <AdicionarAlimento
        visivel={!!adicionarEm}
        fid={fid}
        titulo={refeicoes.find((r) => r.id === adicionarEm)?.nome ?? "Adicionar"}
        recentes={(dados?.recentes ?? []).map((d) => d.dados)}
        favoritos={perfil?.favoritos ?? []}
        aoFechar={() => setAdicionarEm(null)}
        aoFavoritar={(ref, v) => void favoritar(ref, v)}
        aoEscolher={async (item) => {
          await fit.criar(fid, "diario", { ...item, refeicao: adicionarEm! }, data);
          setAdicionarEm(null);
          void recarregar();
        }}
      />

      <Folha
        visivel={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.dados.nome ?? ""}
      >
        {editando ? (
          <Quantidade
            key={editando.id}
            alimento={deItem(editando.dados)}
            inicial={editando.dados}
            rotulo="Salvar"
            aoConfirmar={async (item) => {
              await fit.salvar(fid, "diario", editando.id, {
                ...item,
                refeicao: editando.dados.refeicao,
              });
              setEditando(null);
              void recarregar();
            }}
            aoExcluir={async () => {
              await fit.excluir(fid, "diario", editando.id);
              setEditando(null);
              void recarregar();
            }}
          />
        ) : null}
      </Folha>

      <CopiarRefeicao
        visivel={!!copiarPara}
        refeicoes={refeicoes}
        destino={copiarPara}
        aoFechar={() => setCopiarPara(null)}
        aoCopiar={async (de, refeicaoOrigem) => {
          const origem = (await fit.listar(fid, "diario", de, de)).filter(
            (d) => d.dados.refeicao === refeicaoOrigem,
          );
          if (!origem.length)
            return avisar("Nada para copiar", `Não há itens nessa refeição em ${dataBr(de)}.`);
          for (const o of origem)
            await fit.criar(fid, "diario", { ...o.dados, refeicao: copiarPara! }, data);
          setCopiarPara(null);
          void recarregar();
        }}
      />

      <ConfigurarRefeicoes
        visivel={configurar}
        atuais={refeicoes}
        aoFechar={() => setConfigurar(false)}
        aoSalvar={async (lista) => {
          if (!perfil) return avisar("Preencha o perfil primeiro", "Na aba Hoje.");
          await salvarPerfil({ ...perfil, refeicoes: lista });
          setConfigurar(false);
        }}
      />
    </Tela>
  );
}

function CopiarRefeicao({
  visivel,
  refeicoes,
  destino,
  aoFechar,
  aoCopiar,
}: {
  visivel: boolean;
  refeicoes: Refeicao[];
  destino: string | null;
  aoFechar: () => void;
  aoCopiar: (data: string, refeicao: string) => Promise<void>;
}) {
  const [de, setDe] = useState(dataBr(somarDias(hojeIso(), -1)));
  const [origem, setOrigem] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  const ref = origem ?? destino;
  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo="Copiar refeição"
      acaoTitulo={copiando ? "Copiando…" : "Copiar"}
      acaoDesativada={copiando}
      aoAcao={async () => {
        const d = lerData(de);
        if (!d || !ref) return avisar("Data inválida", "Use dd/mm/aaaa.");
        setCopiando(true);
        try {
          await aoCopiar(d, ref);
        } finally {
          setCopiando(false);
        }
      }}
    >
      <Grupo titulo="De onde">
        <CampoData rotulo="Data" valor={de} aoMudar={setDe} />
      </Grupo>
      <Grupo titulo="Refeição">
        {refeicoes.map((r) => (
          <Linha
            key={r.id}
            titulo={r.nome}
            aoTocar={() => setOrigem(r.id)}
            direita={ref === r.id ? <Texto cor="primaria">✓</Texto> : undefined}
          />
        ))}
      </Grupo>
    </Folha>
  );
}

function ConfigurarRefeicoes({
  visivel,
  atuais,
  aoFechar,
  aoSalvar,
}: {
  visivel: boolean;
  atuais: Refeicao[];
  aoFechar: () => void;
  aoSalvar: (r: Refeicao[]) => Promise<void>;
}) {
  const [lista, setLista] = useState<Refeicao[]>(atuais);
  const [chave, setChave] = useState(visivel);
  if (visivel !== chave) {
    setChave(visivel);
    if (visivel) setLista(atuais);
  }
  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo="Refeições do dia"
      acaoTitulo="Salvar"
      aoAcao={() => {
        const limpa = lista.map((r) => ({ ...r, nome: r.nome.trim() })).filter((r) => r.nome);
        if (!limpa.length) return avisar("Deixe ao menos uma refeição");
        void aoSalvar(limpa);
      }}
    >
      <Grupo rodape="Renomeie, remova ou adicione refeições. Itens já registrados de uma refeição removida continuam no histórico.">
        {lista.map((r, i) => (
          <View key={r.id} style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <CampoLinha
                rotulo={`${i + 1}.`}
                value={r.nome}
                maxLength={40}
                onChangeText={(t) =>
                  setLista((l) => l.map((x, j) => (j === i ? { ...x, nome: t } : x)))
                }
              />
            </View>
            <Pressable
              onPress={async () => {
                if (await confirmar("Remover refeição?", r.nome, "Remover", true))
                  setLista((l) => l.filter((_, j) => j !== i));
              }}
              hitSlop={8}
              style={{ paddingHorizontal: 14 }}
              accessibilityLabel={`Remover ${r.nome}`}
            >
              <Texto cor="perigo">✕</Texto>
            </Pressable>
          </View>
        ))}
        {lista.length < 10 ? (
          <Linha
            icone="add-circle"
            titulo="Adicionar refeição"
            aoTocar={() =>
              setLista((l) => [...l, { id: `r${Date.now().toString(36)}`, nome: "Nova refeição" }])
            }
          />
        ) : null}
      </Grupo>
    </Folha>
  );
}
