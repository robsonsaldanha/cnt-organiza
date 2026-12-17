import { EXERCICIOS } from "@organiza/shared/src/fitness/exercicios";
import { gerarFicha, recordes } from "@organiza/shared/src/fitness/treino";
import { Botao, Carregando, Faixa, Folha, Grupo, Linha, Selo, Tela, Vazio } from "@organiza/ui";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AvisoSaude, CORES_FIT, SeletorFitness } from "../../../../componentes/fitness/Visuais";
import { ErroApi } from "../../../../lib/api";
import { avisar, confirmar } from "../../../../lib/dialogo";
import { fit, num, type Ficha, type Registro, type Sessao } from "../../../../lib/fitness";
import { dataBr } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { duracao, proximoDia } from "../../../../lib/treino";
import { useDados } from "../../../../lib/useDados";

export default function FitnessTreino() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const [sessaoAberta, setSessaoAberta] = useState<Registro<Sessao> | null>(null);
  const [verRecordes, setVerRecordes] = useState(false);
  const [gerando, setGerando] = useState(false);
  const { dados, erro, carregando, recarregar } = useDados(async () => {
    const [perfil, fichas, sessoes] = await Promise.all([
      fit.perfil(fid),
      fit.listar(fid, "ficha"),
      fit.listar(fid, "sessao"),
    ]);
    return { perfil: perfil.dados, fichas, sessoes };
  }, [fid]);

  const perfil = dados?.perfil ?? null;
  const fichas = dados?.fichas ?? [];
  const sessoes = dados?.sessoes ?? [];
  const ativa = fichas.find((f) => f.id === perfil?.fichaAtivaId) ?? null;

  async function ativar(id: string) {
    if (!perfil) return;
    await fit.salvarPerfil(fid, { ...perfil, fichaAtivaId: id });
    void recarregar();
  }

  async function gerar() {
    if (!perfil) return;
    if (
      ativa &&
      !(await confirmar(
        "Gerar ficha nova?",
        "A ficha atual continua salva em “Minhas fichas”. A nova passa a ser a ativa.",
        "Gerar",
      ))
    )
      return;
    setGerando(true);
    try {
      const ficha = gerarFicha(perfil, EXERCICIOS) as Ficha;
      const nova = await fit.criar(fid, "ficha", ficha);
      await fit.salvarPerfil(fid, { ...perfil, fichaAtivaId: nova.id });
      router.push({ pathname: "/fitness/ficha", params: { id: nova.id } });
    } catch (e) {
      avisar("Não foi possível gerar", e instanceof ErroApi ? e.message : undefined);
    } finally {
      setGerando(false);
      void recarregar();
    }
  }

  async function novaEmBranco() {
    const nova = await fit.criar(fid, "ficha", {
      nome: "Minha ficha",
      dias: [{ nome: "A", itens: [] }],
    });
    router.push({ pathname: "/fitness/ficha", params: { id: nova.id } });
  }

  const corpo = () => {
    if (carregando && !dados) return <Carregando />;
    if (!perfil)
      return (
        <Vazio
          icone="person-circle-outline"
          titulo="Preencha o seu perfil"
          texto="Na aba Hoje, conte sua experiência, dias e onde treina: a ficha é montada a partir disso."
        />
      );
    const prox = ativa ? proximoDia(ativa.id, ativa.dados, sessoes) : 0;
    const diaProx = ativa?.dados.dias[prox];
    const recs = recordes(sessoes);
    return (
      <>
        {ativa && diaProx ? (
          <Grupo titulo="Próximo treino" rodape={ativa.dados.nome}>
            <Linha
              icone="barbell"
              corIcone={CORES_FIT.treino}
              titulo={diaProx.nome}
              subtitulo={`${diaProx.itens.length} exercícios${diaProx.cardio ? ` · cardio ${diaProx.cardio.minutos} min` : ""}${diaProx.foco ? ` · ${diaProx.foco}` : ""}`}
            />
            <View style={{ padding: 12 }}>
              <Botao
                titulo="Começar treino"
                largo
                aoTocar={() =>
                  router.push({
                    pathname: "/fitness/sessao",
                    params: { ficha: ativa.id, dia: String(prox) },
                  })
                }
              />
            </View>
            {ativa.dados.dias.map((d, i) =>
              i === prox ? null : (
                <Linha
                  key={i}
                  titulo={d.nome}
                  subtitulo={`${d.itens.length} exercícios`}
                  seta
                  aoTocar={() =>
                    router.push({
                      pathname: "/fitness/sessao",
                      params: { ficha: ativa.id, dia: String(i) },
                    })
                  }
                />
              ),
            )}
          </Grupo>
        ) : (
          <Vazio
            icone="barbell-outline"
            titulo="Nenhuma ficha ativa"
            texto="Gere uma ficha pelo seu perfil (divisão, volume e repetições pelo seu objetivo) e ajuste o que quiser."
          />
        )}

        <Grupo>
          <Linha
            icone="sparkles"
            corIcone="#FF9500"
            titulo={gerando ? "Gerando…" : "Gerar ficha pelo perfil"}
            aoTocar={() => void gerar()}
            desativada={gerando}
          />
          <Linha
            icone="add-circle"
            titulo="Nova ficha em branco"
            aoTocar={() => void novaEmBranco()}
          />
          <Linha
            icone="book"
            corIcone="#34C759"
            titulo="Biblioteca de exercícios"
            seta
            aoTocar={() => router.push("/fitness/exercicios")}
          />
        </Grupo>

        {fichas.length ? (
          <Grupo titulo="Minhas fichas">
            {fichas.map((f) => (
              <Linha
                key={f.id}
                titulo={f.dados.nome}
                subtitulo={`${f.dados.dias.length} ${f.dados.dias.length === 1 ? "dia" : "dias"}`}
                direita={f.id === ativa?.id ? <Selo texto="Ativa" tom="sucesso" /> : undefined}
                seta
                aoTocar={() => router.push({ pathname: "/fitness/ficha", params: { id: f.id } })}
              />
            ))}
          </Grupo>
        ) : null}

        {fichas.length > 1 ? (
          <Grupo titulo="Trocar a ficha ativa">
            {fichas
              .filter((f) => f.id !== ativa?.id)
              .map((f) => (
                <Linha
                  key={f.id}
                  titulo={`Usar “${f.dados.nome}”`}
                  aoTocar={() => void ativar(f.id)}
                />
              ))}
          </Grupo>
        ) : null}

        <Grupo titulo="Histórico">
          {sessoes.length === 0 ? (
            <Linha titulo="Nenhum treino registrado ainda" />
          ) : (
            sessoes
              .slice(0, 15)
              .map((s) => (
                <Linha
                  key={s.id}
                  titulo={s.dados.nomeDia ?? "Treino"}
                  subtitulo={`${dataBr(s.data)} · ${duracao(s.dados.duracaoSeg)} · ${num(s.dados.volumeKg, 0)} kg`}
                  valor={s.dados.kcal ? `${num(s.dados.kcal, 0)} kcal` : undefined}
                  aoTocar={() => setSessaoAberta(s)}
                />
              ))
          )}
          {recs.length ? (
            <Linha
              icone="trophy"
              corIcone="#FFCC00"
              titulo="Recordes"
              valor={String(recs.length)}
              seta
              aoTocar={() => setVerRecordes(true)}
            />
          ) : null}
        </Grupo>

        <Folha visivel={verRecordes} aoFechar={() => setVerRecordes(false)} titulo="Recordes">
          <Grupo rodape="1RM estimado pela fórmula de Epley: carga × (1 + repetições ÷ 30).">
            {recs.map((r) => (
              <Linha
                key={r.exercicioId}
                titulo={r.nome}
                subtitulo={`${num(r.cargaKg)} kg × ${r.reps} · ${dataBr(r.data)}`}
                valor={`${num(r.umRM)} kg`}
              />
            ))}
          </Grupo>
        </Folha>

        <Folha
          visivel={!!sessaoAberta}
          aoFechar={() => setSessaoAberta(null)}
          titulo={sessaoAberta?.dados.nomeDia ?? "Treino"}
        >
          {sessaoAberta ? (
            <>
              <Grupo>
                <Linha titulo="Data" valor={dataBr(sessaoAberta.data)} />
                <Linha titulo="Duração" valor={duracao(sessaoAberta.dados.duracaoSeg)} />
                <Linha titulo="Volume" valor={`${num(sessaoAberta.dados.volumeKg, 0)} kg`} />
                <Linha
                  titulo="Calorias estimadas"
                  valor={`${num(sessaoAberta.dados.kcal, 0)} kcal`}
                />
              </Grupo>
              {sessaoAberta.dados.exercicios.map((x, i) => (
                <Grupo key={i} titulo={x.nome}>
                  {x.series.map((r, j) => (
                    <Linha
                      key={j}
                      titulo={`Série ${j + 1}`}
                      valor={r.feita ? `${num(r.cargaKg)} kg × ${r.reps}` : "não feita"}
                    />
                  ))}
                </Grupo>
              ))}
              {sessaoAberta.dados.cardio.map((c, i) => (
                <Grupo key={`c${i}`} titulo="Cardio">
                  <Linha titulo={c.atividade} valor={`${c.minutos} min · ${c.kcal} kcal`} />
                </Grupo>
              ))}
              <Grupo>
                <Linha
                  titulo="Excluir este treino"
                  destrutiva
                  aoTocar={async () => {
                    if (
                      !(await confirmar(
                        "Excluir treino?",
                        "Ele sai do histórico.",
                        "Excluir",
                        true,
                      ))
                    )
                      return;
                    await fit.excluir(fid, "sessao", sessaoAberta.id);
                    setSessaoAberta(null);
                    void recarregar();
                  }}
                />
              </Grupo>
            </>
          ) : null}
        </Folha>
      </>
    );
  };

  return (
    <Tela titulo="Fitness" aoRecarregar={recarregar}>
      <SeletorFitness atual="treino" />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {corpo()}
      <AvisoSaude />
    </Tela>
  );
}
