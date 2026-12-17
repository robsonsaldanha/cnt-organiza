import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, tarefa, tarefaItem, tarefaLista } from "../src/db/schema.js";
import { ambienteDeTeste } from "./apoio/app.js";
import { cadastrarAdulto } from "./apoio/familia.js";
import { api, casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type Api = ReturnType<typeof api>;
type Tarefa = Record<string, unknown> & {
  id: string;
  titulo: string;
  status: string;
  prazo: string | null;
  listaId: string | null;
  colunaId: string | null;
  serieId: string;
  proximaId: string | null;
  etiquetas: string[];
  itens: { id: string; texto: string; feito: boolean }[];
  podeEditar: boolean;
};
type Lista = {
  id: string;
  nome: string;
  escopo: string;
  colunas: { id: string; nome: string; concluida: boolean }[];
  abertas: number;
};

const relogio = (d: string) => amb.fixarRelogio(new Date(`${d}T15:00:00Z`));

async function criarTarefa(a: Api, corpo: object): Promise<Tarefa> {
  const r = await a.post("/tarefas", { titulo: "Tarefa", ...corpo });
  expect(r.statusCode, r.body).toBe(201);
  return r.json();
}

async function criarLista(a: Api, corpo: object): Promise<Lista> {
  const r = await a.post("/tarefas/listas", { nome: "Casa", escopo: "familia", ...corpo });
  expect(r.statusCode, r.body).toBe(201);
  return r.json();
}

async function abertas(a: Api, q = ""): Promise<Tarefa[]> {
  const r = await a.get(`/tarefas${q}`);
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}

describe("tarefas: básico", () => {
  it("cria na caixa de entrada, cifra título e notas e audita", async () => {
    const c = await casal(amb);
    const t = await criarTarefa(c.adminApi, { titulo: "Ligar pro encanador", notas: "vazamento" });
    expect(t).toMatchObject({
      titulo: "Ligar pro encanador",
      notas: "vazamento",
      listaId: null,
      escopo: "individual",
      status: "aberta",
      prioridade: "nenhuma",
      serieId: t.id,
      podeEditar: true,
    });
    const [linha] = await amb.banco.db.select().from(tarefa).where(eq(tarefa.id, t.id));
    expect(linha!.tituloCifrado.toString("latin1")).not.toContain("encanador");
    expect(linha!.notasCifrado!.toString("latin1")).not.toContain("vazamento");
    const aud = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.entidade, "tarefa"), eq(auditoria.entidadeId, t.id)));
    expect(aud.map((a) => a.acao)).toEqual(["incluir"]);
  });

  it("hora sem prazo e repetição sem prazo são recusadas", async () => {
    const c = await casal(amb);
    expect((await c.adminApi.post("/tarefas", { titulo: "x", hora: "09:00" })).statusCode).toBe(
      400,
    );
    const r = await c.adminApi.post("/tarefas", {
      titulo: "x",
      repeticao: { tipo: "diaria", aCada: 1, base: "prevista" },
    });
    expect(r.statusCode).toBe(400);
    expect(
      (await c.adminApi.post("/tarefas", { titulo: "x", prazo: "2027-02-30" })).statusCode,
    ).toBe(400);
  });

  it("etiquetas novas pelo nome são criadas e reaproveitadas", async () => {
    const c = await casal(amb);
    const t1 = await criarTarefa(c.adminApi, { novasEtiquetas: ["casa", "Mercado"] });
    const t2 = await criarTarefa(c.esposaApi, { novasEtiquetas: ["Casa"] });
    const etiquetas = (await c.adminApi.get("/tarefas/etiquetas")).json() as {
      id: string;
      nome: string;
    }[];
    expect(etiquetas.map((e) => e.nome).sort()).toEqual(["Mercado", "casa"]);
    const casa = etiquetas.find((e) => e.nome === "casa")!.id;
    expect(t1.etiquetas).toHaveLength(2);
    expect(t2.etiquetas).toEqual([casa]);
    expect((await abertas(c.adminApi, `?etiquetaId=${casa}`)).map((t) => t.id)).toEqual([t1.id]);
  });

  it("checklist: incluir, marcar, editar e excluir (lógico)", async () => {
    const c = await casal(amb);
    const t = await criarTarefa(c.adminApi, { itens: ["arroz", "feijão"] });
    expect(t.itens.map((i) => [i.texto, i.feito])).toEqual([
      ["arroz", false],
      ["feijão", false],
    ]);
    const novo = await c.adminApi.post(`/tarefas/${t.id}/itens`, { texto: "café" });
    expect(novo.statusCode, novo.body).toBe(201);
    const [arroz] = t.itens;
    expect(
      (await c.adminApi.patch(`/tarefas/itens/${arroz!.id}`, { feito: true })).statusCode,
    ).toBe(200);
    expect((await c.adminApi.del(`/tarefas/itens/${t.itens[1]!.id}`)).statusCode).toBe(204);
    const d = (await c.adminApi.get(`/tarefas/${t.id}`)).json() as Tarefa;
    expect(d.itens.map((i) => [i.texto, i.feito])).toEqual([
      ["arroz", true],
      ["café", false],
    ]);
    const linhas = await amb.banco.db
      .select()
      .from(tarefaItem)
      .where(eq(tarefaItem.tarefaId, t.id));
    expect(linhas).toHaveLength(3);
  });

  it("busca decifra no servidor e filtra por prioridade e responsável", async () => {
    const c = await casal(amb);
    await criarTarefa(c.adminApi, { titulo: "Pagar luz", prioridade: "alta", escopo: "familia" });
    await criarTarefa(c.adminApi, {
      titulo: "Comprar pão",
      responsavelId: c.esposa.membroId,
      escopo: "familia",
    });
    expect((await abertas(c.esposaApi, "?q=luz")).map((t) => t.titulo)).toEqual(["Pagar luz"]);
    expect((await abertas(c.esposaApi, "?q=PÃO")).map((t) => t.titulo)).toEqual(["Comprar pão"]);
    expect((await abertas(c.esposaApi, "?prioridade=alta")).map((t) => t.titulo)).toEqual([
      "Pagar luz",
    ]);
    expect(
      (await abertas(c.esposaApi, `?responsavelId=${c.esposa.membroId}`)).map((t) => t.titulo),
    ).toEqual(["Comprar pão"]);
  });

  it("excluir é lógico e some das leituras", async () => {
    const c = await casal(amb);
    const t = await criarTarefa(c.adminApi, {});
    expect((await c.adminApi.del(`/tarefas/${t.id}`)).statusCode).toBe(204);
    expect(await abertas(c.adminApi)).toEqual([]);
    expect((await c.adminApi.get(`/tarefas/${t.id}`)).statusCode).toBe(404);
    const [linha] = await amb.banco.db.select().from(tarefa).where(eq(tarefa.id, t.id));
    expect(linha!.excluidoEm).not.toBeNull();
  });
});

describe("tarefas: visibilidade e permissões", () => {
  it("individual: só o dono e quem o vê; família: todos; responsável sempre vê", async () => {
    const c = await casal(amb);
    const minha = await criarTarefa(c.esposaApi, { titulo: "Só minha" });
    const dela = await criarTarefa(c.adminApi, {
      titulo: "Do Robson pra ela",
      responsavelId: c.esposa.membroId,
    });
    await criarTarefa(c.adminApi, { titulo: "Família", escopo: "familia" });
    await criarTarefa(c.adminApi, { titulo: "Só do Robson" });
    const vistas = (await abertas(c.esposaApi)).map((t) => t.titulo).sort();
    expect(vistas).toEqual(["Do Robson pra ela", "Família", "Só minha"]);
    // Sem "A vê B", o admin também não vê a individual dela.
    expect((await c.adminApi.get(`/tarefas/${minha.id}`)).statusCode).toBe(404);
    expect((await c.esposaApi.get(`/tarefas/${dela.id}`)).statusCode).toBe(200);
    // Com visibilidade concedida (admin vê esposa), passa a ver.
    const v = await c.adminApi.put("/visibilidade", {
      quemVe: c.adminMembroId,
      quemEVisto: c.esposa.membroId,
      permitido: true,
    });
    expect(v.statusCode, v.body).toBe(200);
    expect((await c.adminApi.get(`/tarefas/${minha.id}`)).statusCode).toBe(200);
  });

  it("tarefa em lista segue a lista", async () => {
    const c = await casal(amb);
    const pessoal = await criarLista(c.adminApi, { nome: "Trabalho", escopo: "individual" });
    const casa = await criarLista(c.adminApi, { nome: "Casa", escopo: "familia" });
    await criarTarefa(c.adminApi, { titulo: "Relatório", listaId: pessoal.id });
    await criarTarefa(c.adminApi, { titulo: "Lixo", listaId: casa.id });
    expect((await abertas(c.esposaApi)).map((t) => t.titulo)).toEqual(["Lixo"]);
    const listas = (await c.esposaApi.get("/tarefas/listas")).json() as Lista[];
    expect(listas.map((l) => [l.nome, l.abertas])).toEqual([["Casa", 1]]);
    expect(
      (await c.esposaApi.post("/tarefas", { titulo: "x", listaId: pessoal.id })).statusCode,
    ).toBe(400);
  });

  it("outra família não enxerga nada (404)", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    const t = await criarTarefa(a.adminApi, { escopo: "familia" });
    const intruso = api(amb, b.admin, a.familiaId);
    expect((await intruso.get("/tarefas")).statusCode).toBe(403);
    const naFamiliaB = api(amb, b.admin, b.familiaId);
    expect((await naFamiliaB.get(`/tarefas/${t.id}`)).statusCode).toBe(404);
    expect((await naFamiliaB.post(`/tarefas/${t.id}/concluir`)).statusCode).toBe(404);
  });

  it("editar: autor, responsável ou admin; concluir: quem vê", async () => {
    const c = await casal(amb);
    const terceiro = await cadastrarAdulto(amb, c.familiaId, c.admin, "t@exemplo.test", "Tio");
    const tioApi = api(amb, terceiro.token, c.familiaId);
    const t = await criarTarefa(c.esposaApi, { titulo: "Família", escopo: "familia" });
    const r = await tioApi.patch(`/tarefas/${t.id}`, { titulo: "Mudei" });
    expect(r.statusCode).toBe(403);
    expect((await tioApi.del(`/tarefas/${t.id}`)).statusCode).toBe(403);
    const vista = (await tioApi.get(`/tarefas/${t.id}`)).json() as Tarefa;
    expect(vista.podeEditar).toBe(false);
    expect((await tioApi.post(`/tarefas/${t.id}/concluir`)).statusCode).toBe(200);
    expect((await c.adminApi.patch(`/tarefas/${t.id}`, { titulo: "Admin pode" })).statusCode).toBe(
      200,
    );
    const resp = await criarTarefa(c.esposaApi, {
      escopo: "familia",
      responsavelId: terceiro.membroId,
    });
    expect((await tioApi.patch(`/tarefas/${resp.id}`, { prioridade: "alta" })).statusCode).toBe(
      200,
    );
  });
});

describe("tarefas: repetição", () => {
  it("concluir uma repetida cria a próxima (checklist zerado); reabrir desfaz", async () => {
    relogio("2026-12-17");
    const c = await casal(amb);
    const t = await criarTarefa(c.adminApi, {
      titulo: "Lixo",
      prazo: "2026-12-15",
      repeticao: { tipo: "semanal", aCada: 1, dias: [2], base: "prevista" },
      itens: ["reciclável"],
    });
    await c.adminApi.patch(`/tarefas/itens/${t.itens[0]!.id}`, { feito: true });
    const r = await c.adminApi.post(`/tarefas/${t.id}/concluir`);
    expect(r.statusCode, r.body).toBe(200);
    const { tarefa: feita, proxima } = r.json() as { tarefa: Tarefa; proxima: Tarefa };
    expect(feita.status).toBe("concluida");
    expect(proxima).toMatchObject({ prazo: "2026-12-22", status: "aberta", serieId: t.id });
    expect(proxima.itens.map((i) => [i.texto, i.feito])).toEqual([["reciclável", false]]);
    expect(feita.proximaId).toBe(proxima.id);
    // Concluir de novo não gera outra.
    expect((await c.adminApi.post(`/tarefas/${t.id}/concluir`)).statusCode).toBe(409);
    expect((await abertas(c.adminApi)).map((x) => x.id)).toEqual([proxima.id]);
    // Desfazer.
    const re = await c.adminApi.post(`/tarefas/${t.id}/reabrir`);
    expect(re.statusCode, re.body).toBe(200);
    expect((await abertas(c.adminApi)).map((x) => x.id)).toEqual([t.id]);
  });

  it("concluir em paralelo não duplica a próxima", async () => {
    const c = await casal(amb);
    const t = await criarTarefa(c.adminApi, {
      escopo: "familia",
      prazo: "2026-12-17",
      repeticao: { tipo: "diaria", aCada: 1, base: "prevista" },
    });
    const rs = await Promise.all([
      c.adminApi.post(`/tarefas/${t.id}/concluir`),
      c.esposaApi.post(`/tarefas/${t.id}/concluir`),
    ]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const serie = await amb.banco.db.select().from(tarefa).where(eq(tarefa.serieId, t.id));
    expect(serie).toHaveLength(2);
  });

  it("pular gera a próxima sem contar como feita; histórico e sequência no detalhe", async () => {
    relogio("2026-12-17");
    const c = await casal(amb);
    const t = await criarTarefa(c.adminApi, {
      titulo: "Remédio",
      prazo: "2026-12-17",
      repeticao: { tipo: "diaria", aCada: 1, base: "prevista" },
    });
    const p = (await c.adminApi.post(`/tarefas/${t.id}/pular`)).json() as { proxima: Tarefa };
    expect(p.proxima.prazo).toBe("2026-12-18");
    relogio("2026-12-18");
    c.adminApi = api(amb, await amb.tokenDe("admin-a@exemplo.test"), c.familiaId);
    const p2 = (await c.adminApi.post(`/tarefas/${p.proxima.id}/concluir`)).json() as {
      proxima: Tarefa;
    };
    const d = (await c.adminApi.get(`/tarefas/${p2.proxima.id}`)).json() as {
      historico: { status: string; prazo: string }[];
      sequencia: { atual: number; melhor: number };
    };
    expect(d.historico.map((h) => [h.prazo, h.status])).toEqual([
      ["2026-12-18", "concluida"],
      ["2026-12-17", "pulada"],
    ]);
    expect(d.sequencia).toEqual({ atual: 1, melhor: 1 });
    const naoRepete = await criarTarefa(c.adminApi, {});
    expect((await c.adminApi.post(`/tarefas/${naoRepete.id}/pular`)).statusCode).toBe(400);
  });
});

describe("tarefas: listas e kanban", () => {
  it("lista nova vem com A fazer · Fazendo · Feito e a tarefa cai na primeira", async () => {
    const c = await casal(amb);
    const l = await criarLista(c.adminApi, { visao: "kanban" });
    expect(l.colunas.map((x) => [x.nome, x.concluida])).toEqual([
      ["A fazer", false],
      ["Fazendo", false],
      ["Feito", true],
    ]);
    const t = await criarTarefa(c.adminApi, { listaId: l.id });
    expect(t.colunaId).toBe(l.colunas[0]!.id);
    const [linha] = await amb.banco.db.select().from(tarefaLista).where(eq(tarefaLista.id, l.id));
    expect(linha!.nomeCifrado.toString("latin1")).not.toContain("Casa");
  });

  it("mover para a coluna concluída conclui; tirar de lá reabre", async () => {
    const c = await casal(amb);
    const l = await criarLista(c.adminApi, {});
    const [aFazer, fazendo, feito] = l.colunas;
    const t = await criarTarefa(c.adminApi, { listaId: l.id });
    let r = await c.esposaApi.post(`/tarefas/${t.id}/mover`, { colunaId: fazendo!.id });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ colunaId: fazendo!.id, status: "aberta" });
    r = await c.esposaApi.post(`/tarefas/${t.id}/mover`, { colunaId: feito!.id });
    expect(r.json()).toMatchObject({ colunaId: feito!.id, status: "concluida" });
    r = await c.esposaApi.post(`/tarefas/${t.id}/mover`, { colunaId: aFazer!.id });
    expect(r.json()).toMatchObject({ colunaId: aFazer!.id, status: "aberta" });
    // Concluir pela bolinha leva para a coluna concluída.
    const fim = (await c.adminApi.post(`/tarefas/${t.id}/concluir`)).json() as { tarefa: Tarefa };
    expect(fim.tarefa.colunaId).toBe(feito!.id);
    const outra = await criarLista(c.adminApi, { nome: "Outra" });
    expect(
      (await c.adminApi.post(`/tarefas/${t.id}/mover`, { colunaId: outra.colunas[0]!.id }))
        .statusCode,
    ).toBe(400);
  });

  it("colunas: renomear, criar, excluir leva as tarefas para a primeira aberta", async () => {
    const c = await casal(amb);
    const l = await criarLista(c.adminApi, {});
    const nova = await c.adminApi.post(`/tarefas/listas/${l.id}/colunas`, { nome: "Esperando" });
    expect(nova.statusCode, nova.body).toBe(201);
    const t = await criarTarefa(c.adminApi, { listaId: l.id, colunaId: nova.json().id });
    expect(
      (await c.adminApi.patch(`/tarefas/colunas/${l.colunas[1]!.id}`, { nome: "Em andamento" }))
        .statusCode,
    ).toBe(200);
    expect((await c.adminApi.del(`/tarefas/colunas/${nova.json().id}`)).statusCode).toBe(204);
    const d = (await c.adminApi.get(`/tarefas/${t.id}`)).json() as Tarefa;
    expect(d.colunaId).toBe(l.colunas[0]!.id);
    const listas = (await c.adminApi.get("/tarefas/listas")).json() as Lista[];
    expect(listas[0]!.colunas.map((x) => x.nome)).toEqual(["A fazer", "Em andamento", "Feito"]);
    // A última coluna aberta não pode sair.
    await c.adminApi.del(`/tarefas/colunas/${l.colunas[1]!.id}`);
    expect((await c.adminApi.del(`/tarefas/colunas/${l.colunas[0]!.id}`)).statusCode).toBe(400);
  });

  it("mudar a tarefa de lista põe na primeira coluna da nova; excluir a lista leva as tarefas", async () => {
    const c = await casal(amb);
    const a = await criarLista(c.adminApi, { nome: "A" });
    const b = await criarLista(c.adminApi, { nome: "B" });
    const t = await criarTarefa(c.adminApi, { listaId: a.id });
    const r = await c.adminApi.patch(`/tarefas/${t.id}`, { listaId: b.id });
    expect(r.json()).toMatchObject({ listaId: b.id, colunaId: b.colunas[0]!.id });
    expect((await c.esposaApi.del(`/tarefas/listas/${b.id}`)).statusCode).toBe(403);
    expect((await c.adminApi.del(`/tarefas/listas/${b.id}`)).statusCode).toBe(204);
    expect(await abertas(c.adminApi)).toEqual([]);
  });
});

describe("tarefas: concluídas e relatório", () => {
  it("lista concluídas e monta o relatório só com o que a pessoa vê", async () => {
    relogio("2026-12-17");
    const c = await casal(amb);
    const fam = await criarTarefa(c.adminApi, { escopo: "familia", prazo: "2026-12-20" });
    const priv = await criarTarefa(c.adminApi, { prazo: "2026-12-10" });
    await c.esposaApi.post(`/tarefas/${fam.id}/concluir`);
    await c.adminApi.post(`/tarefas/${priv.id}/concluir`);
    const feitas = (await c.adminApi.get("/tarefas?status=concluida")).json() as Tarefa[];
    expect(feitas).toHaveLength(2);
    const rel = (await c.esposaApi.get("/tarefas/relatorio?semanas=4")).json() as {
      porPessoa: { membroId: string; concluidas: number }[];
      prazo: { noPrazo: number; atrasadas: number };
    };
    expect(rel.porPessoa).toEqual([{ membroId: c.esposa.membroId, concluidas: 1 }]);
    expect(rel.prazo).toMatchObject({ noPrazo: 1, atrasadas: 0 });
  });
});
