import { Folha, Grupo, Linha, Texto, useTema } from "@organiza/ui";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import type { Coluna, Etiqueta, Lista, Membro, Tarefa } from "../../lib/tarefas";
import { LinhaTarefa } from "./LinhaTarefa";

/** Pedaço do DOM que usamos no site (o RN-web devolve o elemento HTML na ref). */
type ElementoWeb = {
  setAttribute(n: string, v: string): void;
  addEventListener(tipo: string, fn: (e: EventoArrastar) => void): void;
  removeEventListener(tipo: string, fn: (e: EventoArrastar) => void): void;
};
type EventoArrastar = {
  preventDefault(): void;
  dataTransfer: {
    setData(t: string, v: string): void;
    getData(t: string): string;
    effectAllowed: string;
  } | null;
};

const WEB = Platform.OS === "web";

/** Liga os eventos de arrastar do navegador a uma View (só no site). */
function useArrastavel(id: string) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!WEB || !ref.current) return;
    const el = ref.current as unknown as ElementoWeb;
    el.setAttribute("draggable", "true");
    const inicio = (e: EventoArrastar) => {
      e.dataTransfer?.setData("text/plain", id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
    el.addEventListener("dragstart", inicio);
    return () => el.removeEventListener("dragstart", inicio);
  }, [id]);
  return ref;
}

function useAlvo(aoSoltar: (id: string) => void) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [sobre, setSobre] = useState(false);
  const soltar = useRef(aoSoltar);
  soltar.current = aoSoltar;
  useEffect(() => {
    if (!WEB || !ref.current) return;
    const el = ref.current as unknown as ElementoWeb;
    const passar = (e: EventoArrastar) => {
      e.preventDefault();
      setSobre(true);
    };
    const sair = () => setSobre(false);
    const largar = (e: EventoArrastar) => {
      e.preventDefault();
      setSobre(false);
      const id = e.dataTransfer?.getData("text/plain");
      if (id) soltar.current(id);
    };
    el.addEventListener("dragover", passar);
    el.addEventListener("dragleave", sair);
    el.addEventListener("drop", largar);
    return () => {
      el.removeEventListener("dragover", passar);
      el.removeEventListener("dragleave", sair);
      el.removeEventListener("drop", largar);
    };
  }, []);
  return { ref, sobre };
}

type Props = {
  lista: Lista;
  tarefas: Tarefa[];
  hoje: string;
  listas: Lista[];
  etiquetas: Etiqueta[];
  membros: Membro[];
  aoConcluir: (t: Tarefa) => void;
  aoAbrir: (t: Tarefa) => void;
  aoMover: (t: Tarefa, colunaId: string) => void;
};

function Cartao({
  t,
  ...p
}: Omit<Props, "lista" | "tarefas" | "aoMover"> & { t: Tarefa; aoSegurar: (t: Tarefa) => void }) {
  const { cor } = useTema();
  const ref = useArrastavel(t.id);
  return (
    <View
      ref={ref}
      style={[
        estilos.cartao,
        { backgroundColor: cor.superficie },
        WEB && ({ cursor: "grab" } as object),
      ]}
    >
      <LinhaTarefa
        t={t}
        hoje={p.hoje}
        listas={p.listas}
        etiquetas={p.etiquetas}
        membros={p.membros}
        mostrarLista={false}
        aoConcluir={p.aoConcluir}
        aoAbrir={p.aoAbrir}
        aoSegurar={p.aoSegurar}
      />
    </View>
  );
}

function ColunaKanban({
  coluna,
  doGrupo,
  aoSoltar,
  children,
}: {
  coluna: Coluna;
  doGrupo: number;
  aoSoltar: (id: string) => void;
  children: ReactNode;
}) {
  const { cor } = useTema();
  const { ref, sobre } = useAlvo(aoSoltar);
  return (
    <View
      ref={ref}
      style={[estilos.coluna, { backgroundColor: sobre ? cor.primariaSuave : cor.superficie2 }]}
    >
      <View style={estilos.topoColuna}>
        <Texto variante="destaque" numberOfLines={1} style={{ flex: 1 }}>
          {coluna.nome}
        </Texto>
        <Texto variante="nota" cor="suave">
          {doGrupo}
        </Texto>
      </View>
      {children}
    </View>
  );
}

/**
 * Kanban de uma lista. No site, arrastar o cartão para outra coluna; no celular, segurar o
 * cartão abre "Mover para…".
 */
export function Kanban(p: Props) {
  const [movendo, setMovendo] = useState<Tarefa | null>(null);
  const colunas = p.lista.colunas;
  const primeiraAberta = colunas.find((c) => !c.concluida)?.id;
  const daColuna = (c: Coluna) => p.tarefas.filter((t) => (t.colunaId ?? primeiraAberta) === c.id);

  return (
    <>
      <ScrollView
        horizontal
        contentContainerStyle={estilos.trilho}
        showsHorizontalScrollIndicator={WEB}
      >
        {colunas.map((c) => {
          const doGrupo = daColuna(c);
          return (
            <ColunaKanban
              key={c.id}
              coluna={c}
              doGrupo={doGrupo.length}
              aoSoltar={(id) => {
                const t = p.tarefas.find((x) => x.id === id);
                if (t && (t.colunaId ?? primeiraAberta) !== c.id) p.aoMover(t, c.id);
              }}
            >
              {doGrupo.map((t) => (
                <Cartao key={t.id} t={t} {...p} aoSegurar={setMovendo} />
              ))}
              {!doGrupo.length ? (
                <Texto
                  variante="nota"
                  cor="desativado"
                  style={{ textAlign: "center", padding: 16 }}
                >
                  {WEB ? "Arraste tarefas para cá" : "Vazia"}
                </Texto>
              ) : null}
            </ColunaKanban>
          );
        })}
      </ScrollView>
      <Folha visivel={!!movendo} aoFechar={() => setMovendo(null)} titulo="Mover para…">
        <Grupo titulo={movendo?.titulo}>
          {colunas.map((c) => (
            <Linha
              key={c.id}
              titulo={c.nome}
              icone={c.concluida ? "checkmark-done" : "albums-outline"}
              corIcone={c.concluida ? "#34c759" : "#007aff"}
              valor={(movendo?.colunaId ?? primeiraAberta) === c.id ? "Atual" : undefined}
              aoTocar={() => {
                const t = movendo;
                setMovendo(null);
                if (t && (t.colunaId ?? primeiraAberta) !== c.id) p.aoMover(t, c.id);
              }}
            />
          ))}
        </Grupo>
      </Folha>
    </>
  );
}

const estilos = StyleSheet.create({
  trilho: { gap: 12, paddingHorizontal: 16, paddingVertical: 12, alignItems: "flex-start" },
  coluna: { width: 300, borderRadius: 14, padding: 8, gap: 8, minHeight: 120 },
  topoColuna: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  cartao: { borderRadius: 10, overflow: "hidden" },
});
