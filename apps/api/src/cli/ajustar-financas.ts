import { readFile } from "node:fs/promises";
import { and, asc, eq } from "drizzle-orm";
import { registrarAuditoria } from "../auditoria.js";
import { carregarConfig } from "../config.js";
import { criarContexto, emTransacao } from "../contexto.js";
import { criarDb } from "../db/cliente.js";
import { conta, familia, usuario } from "../db/schema.js";
import { naoExcluido } from "../exclusao.js";
import { cifrarCentavos, em, hoje } from "../modulos/financas/comum.js";
import { contaBasica } from "../modulos/financas/contas.js";
import { faturasPrevistas, gravarFaturasPrevistas } from "../modulos/financas/faturas-previstas.js";
import { calcularSaldo, movimentosDasContas } from "../modulos/financas/saldos.js";
import { hashEmail } from "../seguranca/cifra.js";

// Ajuste feito pelo suporte a pedido da família (saldo de hoje e faturas já previstas).
//   node dist/cli/ajustar-financas.js                         → ids das famílias
//   node dist/cli/ajustar-financas.js <familiaId>             → contas e cartões
//   node dist/cli/ajustar-financas.js <familiaId> <ajuste.json> [--gravar]
// ajuste.json: { "saldos": { "<contaId>": centavosHoje }, "faturas": { "<cartaoId>": { "AAAA-MM": centavos } } }
// O saldo informado é o de hoje: o saldo inicial vira (saldo de hoje − lançamentos já feitos).
// Sem --gravar só mostra a prévia. Autoria: conta de suporte (DEV_EMAIL); tudo auditado.
const [familiaId, arquivo] = process.argv.slice(2);
const gravar = process.argv.includes("--gravar");
const config = carregarConfig(process.env);
const { db, fechar } = criarDb(config.databaseUrl);
const reais = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

try {
  const ctx = criarContexto(config, db);
  if (!familiaId) {
    const fs = await db.select({ id: familia.id }).from(familia).where(naoExcluido(familia));
    for (const f of fs) console.log(f.id);
  } else {
    const [dev] = await db
      .select({ id: usuario.id })
      .from(usuario)
      .where(eq(usuario.emailHash, hashEmail(config.chaveHmac, config.devEmail)));
    if (!dev) throw new Error("conta de suporte não ativada");
    const chave = await ctx.chaves.daFamilia(familiaId);
    await registrarAuditoria(db, chave, {
      acao: "acesso_dev",
      entidade: "familia",
      entidadeId: familiaId,
      familiaId,
      usuarioId: dev.id,
      depois: {
        metodo: "CLI",
        rota: `ajustar-financas${arquivo ? (gravar ? " gravar" : " previa") : " listar"}`,
      },
    });
    const linhas = await db
      .select()
      .from(conta)
      .where(and(eq(conta.familiaId, familiaId), naoExcluido(conta)))
      .orderBy(asc(conta.criadoEm));
    const movs = await movimentosDasContas(
      ctx,
      chave,
      familiaId,
      linhas.map((l) => l.id),
    );
    const previstas = await faturasPrevistas(
      ctx,
      chave,
      familiaId,
      linhas.map((l) => l.id),
    );
    const info = linhas.map((l) => {
      const b = contaBasica(chave, l);
      return {
        linha: l,
        b,
        saldo: calcularSaldo(l.id, b.saldoInicialCentavos, movs),
        movimento: calcularSaldo(l.id, 0, movs),
      };
    });

    if (!arquivo) {
      for (const { linha: l, b, saldo } of info) {
        const vinc = info.find((x) => x.linha.id === l.contaVinculadaId)?.b.nome;
        console.log(
          [
            l.id,
            l.tipo,
            b.nome,
            l.tipo === "cartao_credito"
              ? `fecha ${l.diaFechamento ?? "-"} vence ${l.diaVencimento ?? "-"}${vinc ? ` (na conta ${vinc})` : ""}${b.faturaInicialCentavos ? ` em aberto ${reais(b.faturaInicialCentavos)} vence ${b.faturaInicialVencimento}` : ""}`
              : `saldo ${reais(saldo)} (inicial ${reais(b.saldoInicialCentavos)})`,
            (previstas.get(l.id) ?? []).map((p) => `${p.mes} ${reais(p.valorCentavos)}`).join(", "),
          ]
            .filter(Boolean)
            .join(" | "),
        );
      }
    } else {
      const ajuste = JSON.parse(await readFile(arquivo, "utf8")) as {
        saldos?: Record<string, number>;
        faturas?: Record<string, Record<string, number>>;
      };
      const achar = (id: string) => {
        const i = info.find((x) => x.linha.id === id);
        if (!i) throw new Error(`conta ${id} não encontrada`);
        return i;
      };
      console.log(gravar ? "GRAVANDO" : "PRÉVIA (nada gravado; rode com --gravar)");
      console.log(`Hoje: ${hoje(ctx)}`);
      for (const [id, alvo] of Object.entries(ajuste.saldos ?? {})) {
        const i = achar(id);
        if (i.linha.tipo === "cartao_credito") throw new Error(`${i.b.nome} é cartão`);
        const inicial = alvo - i.movimento;
        console.log(
          `${i.b.nome}: saldo ${reais(i.saldo)} → ${reais(alvo)} (inicial ${reais(i.b.saldoInicialCentavos)} → ${reais(inicial)})`,
        );
        if (gravar)
          await emTransacao(ctx, async (ctx) => {
            await ctx.db
              .update(conta)
              .set({
                saldoInicialCifrado: cifrarCentavos(
                  chave,
                  inicial,
                  em("conta", id)("saldo_inicial_cifrado"),
                ),
                atualizadoEm: ctx.agora(),
                atualizadoPor: dev.id,
              })
              .where(eq(conta.id, id));
            await registrarAuditoria(ctx.db, chave, {
              acao: "editar",
              entidade: "conta",
              entidadeId: id,
              familiaId,
              usuarioId: dev.id,
              antes: i.b,
              depois: { ...i.b, saldoInicialCentavos: inicial },
            });
          });
      }
      for (const [id, meses] of Object.entries(ajuste.faturas ?? {})) {
        const i = achar(id);
        if (i.linha.tipo !== "cartao_credito") throw new Error(`${i.b.nome} não é cartão`);
        if (!i.linha.diaVencimento) throw new Error(`${i.b.nome} sem dia de vencimento`);
        const pedidos = Object.entries(meses).map(([mes, valorCentavos]) => {
          if (
            !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ||
            !Number.isInteger(valorCentavos) ||
            valorCentavos <= 0
          )
            throw new Error(`fatura inválida: ${mes}`);
          return { mes, valorCentavos };
        });
        console.log(
          `${i.b.nome}: ${pedidos.map((p) => `${p.mes} ${reais(p.valorCentavos)}`).join(", ")}`,
        );
        // A lista por mês substitui a "fatura em aberto" (senão o valor contaria duas vezes).
        if (i.b.faturaInicialCentavos)
          console.log(`  (tira a fatura em aberto de ${reais(i.b.faturaInicialCentavos)})`);
        if (gravar)
          await emTransacao(ctx, async (ctx) => {
            if (i.b.faturaInicialCentavos) {
              await ctx.db
                .update(conta)
                .set({
                  faturaInicialCifrado: null,
                  faturaInicialVencimento: null,
                  atualizadoEm: ctx.agora(),
                  atualizadoPor: dev.id,
                })
                .where(eq(conta.id, id));
              await registrarAuditoria(ctx.db, chave, {
                acao: "editar",
                entidade: "conta",
                entidadeId: id,
                familiaId,
                usuarioId: dev.id,
                antes: i.b,
                depois: { ...i.b, faturaInicialCentavos: null, faturaInicialVencimento: null },
              });
            }
            await gravarFaturasPrevistas(
              ctx,
              { chave, fid: familiaId, autor: dev.id },
              id,
              pedidos,
            );
          });
      }
    }
  }
} catch (e) {
  console.error(`Falhou: ${e instanceof Error ? e.message : "erro"}`);
  process.exitCode = 1;
} finally {
  await fechar();
}
