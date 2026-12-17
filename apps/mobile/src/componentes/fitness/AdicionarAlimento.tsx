import {
  MEDIDAS_TACO,
  nutrientesPara,
  resumoReceita,
  type Medida,
} from "@organiza/shared/src/fitness/alimentacao";
import {
  Botao,
  Campo,
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Linha,
  Segmentos,
  Texto,
} from "@organiza/ui";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { ErroApi } from "../../lib/api";
import {
  FONTE_TACO,
  fit,
  lerNum,
  num,
  type AlimentoProprio,
  type ItemComida,
  type Nutrientes,
  type RefAlimento,
  type Receita,
  type Registro,
} from "../../lib/fitness";
import { CampoLinha } from "../CampoLinha";

/** Alimento escolhido, com valores por 100 g e medidas caseiras. */
export type Escolhido = { ref: RefAlimento; nome: string; por100: Nutrientes; medidas: Medida[] };

type Aba = "buscar" | "recentes" | "favoritos" | "meus";

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const mesmaRef = (a: RefAlimento, b: RefAlimento) => a.fonte === b.fonte && a.id === b.id;

export function deProprio(r: Registro<AlimentoProprio>): Escolhido {
  return {
    ref: { fonte: "proprio", id: r.id },
    nome: r.dados.nome,
    por100: r.dados,
    medidas: r.dados.medidas,
  };
}
export function deReceita(r: Registro<Receita>): Escolhido {
  const res = resumoReceita(r.dados);
  return {
    ref: { fonte: "receita", id: r.id },
    nome: r.dados.nome,
    por100: res.por100,
    medidas: [{ nome: "porção", gramas: res.gramasPorcao }],
  };
}
/** Um item já registrado vira "escolhido" de novo (recentes): valores por 100 g recalculados. */
export function deItem(i: ItemComida): Escolhido {
  const f = i.gramas > 0 ? 100 / i.gramas : 0;
  const m = (v: number | null | undefined) => (v == null ? null : Math.round(v * f * 10) / 10);
  return {
    ref: i.ref,
    nome: i.nome,
    por100: {
      kcal: Math.round(i.kcal * f),
      proteinaG: m(i.proteinaG) ?? 0,
      carboidratoG: m(i.carboidratoG) ?? 0,
      gorduraG: m(i.gorduraG) ?? 0,
      fibraG: m(i.fibraG),
      sodioMg: m(i.sodioMg),
    },
    medidas:
      i.ref.fonte === "taco"
        ? (MEDIDAS_TACO[Number(i.ref.id)] ?? [])
        : i.medida
          ? [{ nome: i.medida.nome, gramas: i.gramas / i.medida.quantidade }]
          : [],
  };
}

/**
 * Folha para escolher um alimento (TACO, próprios, receitas, recentes, favoritos) e a quantidade.
 * Devolve o item calculado; quem chama decide onde gravar (diário, receita, plano).
 */
export function AdicionarAlimento({
  visivel,
  fid,
  titulo,
  recentes,
  favoritos,
  semReceitas,
  aoFechar,
  aoEscolher,
  aoFavoritar,
}: {
  visivel: boolean;
  fid: string;
  titulo: string;
  recentes: ItemComida[];
  favoritos: RefAlimento[];
  semReceitas?: boolean;
  aoFechar: () => void;
  aoEscolher: (item: ItemComida) => Promise<void> | void;
  aoFavoritar?: (ref: RefAlimento, favorito: boolean) => void;
}) {
  const [aba, setAba] = useState<Aba>("buscar");
  const [busca, setBusca] = useState("");
  const [resultado, setResultado] = useState<Escolhido[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [proprios, setProprios] = useState<Escolhido[]>([]);
  const [favs, setFavs] = useState<Escolhido[] | null>(null);
  const [escolhido, setEscolhido] = useState<Escolhido | null>(null);

  useEffect(() => {
    if (!visivel) return;
    setAba("buscar");
    setBusca("");
    setResultado(null);
    setEscolhido(null);
    setFavs(null);
    void (async () => {
      const [a, r] = await Promise.all([
        fit.listar(fid, "alimento"),
        semReceitas ? Promise.resolve([]) : fit.listar(fid, "receita"),
      ]);
      setProprios([...a.map(deProprio), ...r.map(deReceita)]);
    })().catch(() => setProprios([]));
  }, [visivel, fid, semReceitas]);

  // Busca na TACO com atraso (enquanto digita).
  useEffect(() => {
    const q = busca.trim();
    if (q.length < 2) {
      setResultado(null);
      return;
    }
    setBuscando(true);
    const t = setTimeout(() => {
      fit
        .taco(q)
        .then((lista) =>
          setResultado(
            lista.map((x) => ({
              ref: { fonte: "taco", id: String(x.id) },
              nome: x.nome,
              por100: x,
              medidas: MEDIDAS_TACO[x.id] ?? [],
            })),
          ),
        )
        .catch(() => setResultado([]))
        .finally(() => setBuscando(false));
    }, 350);
    return () => clearTimeout(t);
  }, [busca]);

  // Favoritos: TACO busca os valores; próprios e receitas já estão carregados.
  useEffect(() => {
    if (aba !== "favoritos" || favs) return;
    void Promise.all(
      favoritos.map(async (ref): Promise<Escolhido | null> => {
        if (ref.fonte === "taco") {
          const x = await fit.tacoPorId(ref.id).catch(() => null);
          return x ? { ref, nome: x.nome, por100: x, medidas: MEDIDAS_TACO[x.id] ?? [] } : null;
        }
        return proprios.find((p) => mesmaRef(p.ref, ref)) ?? null;
      }),
    ).then((l) => setFavs(l.filter((x): x is Escolhido => !!x)));
  }, [aba, favs, favoritos, proprios]);

  const listaRecentes = useMemo(() => {
    const vistos: Escolhido[] = [];
    for (const i of recentes)
      if (!vistos.some((v) => mesmaRef(v.ref, i.ref))) vistos.push(deItem(i));
    return vistos.slice(0, 30);
  }, [recentes]);

  const meusFiltrados = useMemo(() => {
    const b = semAcento(busca.trim());
    return proprios.filter((p) => !b || semAcento(p.nome).includes(b));
  }, [proprios, busca]);

  const linha = (x: Escolhido) => (
    <Linha
      key={`${x.ref.fonte}-${x.ref.id}`}
      titulo={x.nome}
      subtitulo={`${num(x.por100.kcal, 0)} kcal · P ${num(x.por100.proteinaG)} · C ${num(x.por100.carboidratoG)} · G ${num(x.por100.gorduraG)} (100 g)${x.ref.fonte === "receita" ? " · receita" : x.ref.fonte === "proprio" ? " · meu" : ""}`}
      seta
      aoTocar={() => setEscolhido(x)}
    />
  );

  return (
    <Folha visivel={visivel} aoFechar={aoFechar} titulo={escolhido ? escolhido.nome : titulo}>
      {escolhido ? (
        <Quantidade
          alimento={escolhido}
          favorito={favoritos.some((f) => mesmaRef(f, escolhido.ref))}
          aoFavoritar={aoFavoritar ? (v) => aoFavoritar(escolhido.ref, v) : undefined}
          aoVoltar={() => setEscolhido(null)}
          aoConfirmar={aoEscolher}
          rotulo="Adicionar"
        />
      ) : (
        <>
          <View style={{ marginTop: 12 }}>
            <Segmentos<Aba>
              opcoes={[
                { valor: "buscar", rotulo: "Buscar" },
                { valor: "recentes", rotulo: "Recentes" },
                { valor: "favoritos", rotulo: "Favoritos" },
                { valor: "meus", rotulo: "Meus" },
              ]}
              valor={aba}
              aoMudar={setAba}
            />
          </View>
          {aba === "buscar" || aba === "meus" ? (
            <View style={{ marginHorizontal: 16, marginTop: 12 }}>
              <Campo
                value={busca}
                onChangeText={setBusca}
                placeholder={aba === "buscar" ? "Ex.: arroz, frango grelhado, banana" : "Filtrar"}
                autoCorrect={false}
                accessibilityLabel="Buscar alimento"
              />
            </View>
          ) : null}
          {aba === "buscar" ? (
            <>
              {meusFiltrados.length && busca.trim().length >= 2 ? (
                <Grupo titulo="Meus alimentos e receitas">
                  {meusFiltrados.slice(0, 5).map(linha)}
                </Grupo>
              ) : null}
              {buscando && !resultado ? (
                <Carregando />
              ) : resultado ? (
                <Grupo titulo="Tabela TACO" rodape={FONTE_TACO}>
                  {resultado.length
                    ? resultado.map(linha)
                    : [<Linha key="n" titulo="Nada encontrado. Tente outra palavra." />]}
                </Grupo>
              ) : (
                <Texto variante="nota" cor="suave" style={{ margin: 20 }}>
                  Digite ao menos 2 letras. A busca ignora acentos.
                </Texto>
              )}
            </>
          ) : null}
          {aba === "recentes" ? (
            <Grupo titulo="Usados nos últimos dias">
              {listaRecentes.length
                ? listaRecentes.map(linha)
                : [<Linha key="n" titulo="Nada ainda" />]}
            </Grupo>
          ) : null}
          {aba === "favoritos" ? (
            favs ? (
              <Grupo rodape="Marque a estrela ao escolher a quantidade de um alimento.">
                {favs.length ? favs.map(linha) : [<Linha key="n" titulo="Nenhum favorito" />]}
              </Grupo>
            ) : (
              <Carregando />
            )
          ) : null}
          {aba === "meus" ? (
            <Grupo rodape="Cadastre alimentos e receitas em Dieta → Meus alimentos / Receitas.">
              {meusFiltrados.length
                ? meusFiltrados.map(linha)
                : [<Linha key="n" titulo="Nenhum alimento próprio" />]}
            </Grupo>
          ) : null}
          <View style={{ height: 24 }} />
        </>
      )}
    </Folha>
  );
}

/** Escolha da quantidade (gramas ou medida caseira) com o cálculo ao vivo. */
export function Quantidade({
  alimento,
  inicial,
  favorito,
  rotulo,
  aoFavoritar,
  aoVoltar,
  aoConfirmar,
  aoExcluir,
}: {
  alimento: Escolhido;
  inicial?: ItemComida;
  favorito?: boolean;
  rotulo: string;
  aoFavoritar?: (v: boolean) => void;
  aoVoltar?: () => void;
  aoConfirmar: (item: ItemComida) => Promise<void> | void;
  aoExcluir?: () => void;
}) {
  const opcoes = [{ nome: "gramas", gramas: 1 }, ...alimento.medidas];
  const [medida, setMedida] = useState(() => {
    const m = inicial?.medida?.nome;
    return Math.max(0, m ? opcoes.findIndex((o) => o.nome === m) : alimento.medidas.length ? 1 : 0);
  });
  const [qtd, setQtd] = useState(() =>
    inicial
      ? String(inicial.medida?.quantidade ?? inicial.gramas).replace(".", ",")
      : alimento.medidas.length
        ? "1"
        : "100",
  );
  const [fav, setFav] = useState(!!favorito);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const m = opcoes[medida] ?? opcoes[0]!;
  const q = lerNum(qtd) ?? 0;
  const gramas = Math.round(q * m.gramas * 10) / 10;
  const n = nutrientesPara(alimento.por100, gramas);

  async function confirmar() {
    if (!(gramas > 0 && gramas <= 10000)) return setErro("Informe uma quantidade válida.");
    setSalvando(true);
    try {
      await aoConfirmar({
        ref: alimento.ref,
        nome: alimento.nome.slice(0, 200),
        gramas,
        medida: medida === 0 ? null : { nome: m.nome, quantidade: q },
        ...n,
      });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo titulo="Quantidade">
        <CampoLinha
          rotulo={medida === 0 ? "Gramas" : "Quantidade"}
          value={qtd}
          onChangeText={setQtd}
          keyboardType="decimal-pad"
          autoFocus
        />
        {opcoes.map((o, i) => (
          <Linha
            key={o.nome}
            titulo={i === 0 ? "Em gramas" : `${o.nome} (${num(o.gramas)} g)`}
            aoTocar={() => {
              if (i === medida) return;
              setMedida(i);
              setQtd(i === 0 ? String(Math.round(gramas) || 100) : "1");
            }}
            direita={i === medida ? <Texto cor="primaria">✓</Texto> : undefined}
          />
        ))}
      </Grupo>
      <Grupo titulo={`${num(gramas)} g`}>
        <Linha titulo="Calorias" valor={`${num(n.kcal, 0)} kcal`} />
        <Linha titulo="Proteína" valor={`${num(n.proteinaG)} g`} />
        <Linha titulo="Carboidrato" valor={`${num(n.carboidratoG)} g`} />
        <Linha titulo="Gordura" valor={`${num(n.gorduraG)} g`} />
        {n.fibraG != null ? <Linha titulo="Fibra" valor={`${num(n.fibraG)} g`} /> : null}
        {n.sodioMg != null ? <Linha titulo="Sódio" valor={`${num(n.sodioMg, 0)} mg`} /> : null}
      </Grupo>
      {aoFavoritar ? (
        <Grupo>
          <Linha
            icone={fav ? "star" : "star-outline"}
            corIcone="#FFCC00"
            titulo={fav ? "Favorito" : "Marcar como favorito"}
            aoTocar={() => {
              setFav(!fav);
              aoFavoritar(!fav);
            }}
          />
        </Grupo>
      ) : null}
      <View style={{ flexDirection: "row", gap: 12, margin: 16 }}>
        {aoVoltar ? (
          <Pressable onPress={aoVoltar} style={{ padding: 12 }}>
            <Texto cor="primaria">Voltar</Texto>
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Botao titulo={rotulo} largo carregando={salvando} aoTocar={() => void confirmar()} />
        </View>
      </View>
      {aoExcluir ? (
        <Grupo>
          <Linha titulo="Remover" destrutiva aoTocar={aoExcluir} />
        </Grupo>
      ) : null}
      <View style={{ height: 24 }} />
    </>
  );
}
