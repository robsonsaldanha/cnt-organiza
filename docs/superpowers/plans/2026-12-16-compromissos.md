# Compromissos — plano de implementação

**Spec:** [`2026-12-16-compromissos-design.md`](../specs/2026-12-16-compromissos-design.md) · Execução: inline (Claude), revisão ao final.

## Restrições globais

- Cifra v2 com AAD em todo campo sensível (`em("compromisso", id)(...)`); auditoria em toda escrita; exclusão lógica; permissões de `conta_pagar` (`acessoFinancas`, `registroVisivel`, `podeAlterar`).
- Textos de UI em português; "conta" só para conta bancária/cartão.

## Tarefa 1 — Banco

- `packages/shared`: `TIPOS_COMPROMISSO = ["unico","parcelado","recorrente"]`, `PERIODICIDADES = ["mensal","anual"]`, `AO_TERMINAR = ["encerrar","renovar","reajustar"]`.
- `schema.ts`: tabela `compromisso` (familia, membro, descrição/favorecido/valor cifrados, categoria, tipo, periodicidade, parcelas, ao_terminar, ciclo, inicio_ciclo, precisa_valor, status ativo|encerrado, conta, método, pago por, escopo, lembrete, rastreio); `compromisso_valor` (histórico: compromisso, ciclo, desde, valor cifrado); `conta_pagar` + `compromisso_id`, `ciclo`, índice único (`compromisso_id`,`ciclo`,`parcela_numero`).
- Migração `0003` via drizzle-kit; `migrar-cifra` conhece as colunas novas.

## Tarefa 2 — Regras puras (`compromissos-regras.ts`)

- `datasDoCiclo(inicio, periodicidade, n)`, `horizonte(hoje, periodicidade)`, `deveRenovar(ultimoVencimento, hoje)` (≤ 45 dias), `proximoInicio(ultimo, periodicidade)`.
- Testes unitários: fim de mês (31 → 28/29), anual, horizonte, limite de 45 dias.

## Tarefa 3 — API

- `POST/GET /compromissos`, `GET/PATCH/DELETE /compromissos/:id`, `POST /compromissos/:id/valor`, `POST /compromissos/:id/encerrar`.
- `abastecer(ctx, acc)`: chamado nas leituras de compromissos, contas a pagar e resumo; gera vencimentos faltantes e renovações (aviso para o dono quando reajuste).
- Vencimento (`/contas-pagar`) devolve `compromissoId` e `precisaValor`.
- Testes (`financas-compromissos.test.ts`): cada tipo gera o certo; sem prazo completa o horizonte ao avançar o relógio; renovar e reajustar no limite de 45 dias (aviso, valor a definir, informar valor preenche e entra no histórico); editar propaga só para pendentes futuros; encerrar e excluir descartam pendentes; idempotência (duas leituras não duplicam); outra família / adulto sem permissão → 404/403.

## Tarefa 4 — App

- `lib/financas.ts`: tipos e chamadas de compromissos.
- `FormCompromisso` (novo/editar) com tipo, prazo, ao terminar, pagamento.
- Tela `compromissos.tsx` (lista ativos/encerrados + folha de detalhe: prazo, histórico, informar valor novo, editar, encerrar, excluir); link na barra lateral e no topo de "A pagar".
- "A pagar": botão + cria compromisso; textos "vencimento"; faixa "Informe o valor novo" quando houver compromisso precisando de valor.
- Revisar textos com "conta" que significam compromisso.

## Tarefa 5 — Docs e entrega

- `docs/modulos/financas.md`, `BANCO.md`, `PERMISSOES.md` se precisar; sessão; PR, CI, merge; deploy da API com backup e migração; site; atualização automática para o app 0.3.0.

## Foco da revisão

1. Renovação com relógio avançado vários ciclos de uma vez (catch-up) não gera ciclos duplicados nem pula.
2. Leituras simultâneas não duplicam vencimentos.
3. Vencimento pago de um compromisso editado depois não muda.
4. Compromisso individual de outra pessoa não aparece nem é abastecido para quem não vê.
5. Dia 31 em meses curtos e 29/02 no anual.
