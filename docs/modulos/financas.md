# Módulo Finanças

Origem: [design §7 e §7.1](../superpowers/specs/2026-12-15-cnt-organiza-design.md#7-modelo-de-domínio). Estado: **no ar (Fase 4)** — API e telas (Android e web). Contrato: plano `2026-12-15-fases-3-a-7-app-utilizavel.md`, seção "Contrato da API de finanças (frente C)".

## Conceitos

- **Conta financeira:** pessoal por padrão; **conjunta** opcional (habilitada pelo admin). Tipos: corrente, poupança, carteira digital, dinheiro. Tem **saldo inicial**; saldo atual = inicial + lançamentos confirmados.
- **Cartão de crédito:** tem dono, dia de fechamento e vencimento. Pode ser **repassado** a outro membro com **limite próprio**. Estourar limite gera alerta (usuário e admin), não bloqueio.
- **Lançamento:** valor, tipo (despesa, receita, transferência), data, descrição, **categoria**, **favorecido**, conta ou cartão, escopo (família/individual), **pago por**, origem (manual/notificação), parcela.
- **Conta a pagar:** descrição, valor, vencimento, recorrência, status (pendente/paga), lembrete local antes do vencimento. Marcar como paga gera o lançamento.
- **Recorrência:** valor padrão editável daqui pra frente; opção "valor a definir".
- **Parcelamento/empréstimo:** total, nº de parcelas, valor, credor, progresso ("12/24"); parcelas futuras geradas.
- **Categorias:** lista padrão editável pela família. **Favorecido** é campo separado (proprietário, banco credor, loja).
- **Listas fixas** para método (PIX, boleto, crédito, débito, dinheiro), banco e categoria — sem texto livre.

## Regras

- **Cartão:** compra conta como gasto **no mês da compra**. A **fatura** é gerada como conta a pagar; pagá-la é **transferência** (conta → cartão), não gasto novo.
- **Transferência** entre contas não é gasto nem receita.
- **Notificação × conta a pagar:** se uma notificação de pagamento bate com conta pendente próxima do vencimento, a sugestão oferece "marcar como paga" em vez de criar lançamento novo.
- **Atrasadas** são destacadas e pedem pagar ou descartar.
- Todo lançamento confirmado é editável e excluível (exclusão lógica).

## API

Prefixo `/api/familias/:fid`, autenticação `Bearer`. Código em `apps/api/src/modulos/financas/`. Valores sempre **inteiros em centavos** (`...Centavos`), cifrados no banco; datas `AAAA-MM-DD`; mês `AAAA-MM` (padrão: mês atual no fuso de São Paulo). Listas fixas (`BANCOS`, `METODOS`, `TIPOS_CONTA` e outras) em `packages/shared/src/financas.ts` — a API mantém uma cópia em `listas.ts` (roda JavaScript compilado; um teste garante que são iguais).

| Rota | Faz |
|---|---|
| `GET /categorias` | Lista; família sem nenhuma categoria recebe a lista padrão na hora |
| `POST /categorias`, `PATCH/DELETE /categorias/:id` | Admin ou adulto; exclusão lógica |
| `GET /contas?mes` | Contas visíveis com `saldoCentavos`; cartão traz `limiteCentavos`, `usadoNoMesCentavos` e `repasses` |
| `POST /contas`, `PATCH/DELETE /contas/:id` | Dono, admin ou dev altera; `conjunta` e troca de dono só admin |
| `PUT /contas/:id/repasses` | Substitui os repasses do cartão: `[{membroId, limiteCentavos}]` (dono ou admin) |
| `GET /lancamentos?mes&contaId&categoriaId&escopo` | Lançamentos visíveis do mês |
| `POST /lancamentos` | Cria; `parcelas>1` gera o grupo (`valorCentavos` = valor de cada parcela, uma por mês) |
| `PATCH/DELETE /lancamentos/:id` | Dono, admin ou dev; exclusão lógica |
| `GET /contas-pagar?mes&status`, `GET /contas-pagar/atrasadas` | Lista (sem `mes`: todas) |
| `POST /contas-pagar` | Cria; `recorrencia=mensal` gera 12 ocorrências, `anual` gera 2; `parcelas>1` gera N |
| `PATCH /contas-pagar/:id?aplicar=esta\|futuras` | Edita uma ou ela + as pendentes seguintes do grupo (vencimento só com `esta`). Paga ou descartada → 409 (edite o lançamento) |
| `POST /contas-pagar/:id/pagar` | Cria o lançamento (`origem=conta_pagar`) e marca paga, numa transação |
| `POST /contas-pagar/:id/descartar`, `DELETE /contas-pagar/:id` | Descarta pendente / exclusão lógica |
| `GET /resumo?mes` | Entradas, saídas e por categoria (família e individual), a pagar, atrasadas, faturas, saldos |
| `GET /sugestoes?status`, `GET /sugestoes/contagem` | "A confirmar" (padrão `pendente`) |
| `POST /sugestoes` | Do celular; a mesma notificação em 10 min devolve a existente (200); traz `contaPagarProvavel` (valor ±1%, vencimento ±5 dias) |
| `POST /sugestoes/:id/confirmar` | Corpo de lançamento (tudo editável) ou `{contaPagarId}` (paga a conta); transação |
| `POST /sugestoes/:id/descartar` | |

Rotas do dev: `GET /api/dev/familias` (famílias com membros), `GET /api/dev/lixeira?entidade&familiaId&pagina` (excluídos decifrados), `POST /api/dev/usuarios/:id/resetar-senha`; `POST /api/dev/reativar` aceita as entidades de finanças. Todo acesso do dev a dados de família é auditado (`acesso_dev`).

### Visibilidade

- Lançamento e conta a pagar `escopo=familia`: todos os membros. `individual`: dono + quem [`podeVer`](../PERMISSOES.md) o dono. Fora da visão → 404.
- Conta pessoal: dono + quem `podeVer` o dono + (cartão) membro com repasse, que só vê o próprio repasse: a API devolve o cartão com `parcial: true`, sem saldo e com o limite e o uso do mês **dele**; o cartão não entra nas faturas nem na lista de contas do resumo dessa pessoa. Conjunta: todos.
- Lançamento da família numa conta que a pessoa não vê: o gasto aparece, mas sem a conta (`contaId` nulo); filtrar por essa conta → 400.
- Sugestão em conta conjunta excluída volta a ser vista só por quem recebeu.
- "A vê B" é só leitura: A não paga, edita nem descarta conta individual de B (403). Conta a pagar da família qualquer adulto paga.
- Sugestão: quem recebeu; se a conta for conjunta ou cartão repassado, todos que usam a conta. Ao confirmar, o lançamento fica no nome de quem recebeu.
- O dev vê tudo (suporte), sempre auditado.

### Alerta de limite

Despesa em cartão repassado que deixa o uso do mês do membro **acima** do limite do repasse gera aviso (`tipo=limite_cartao`) para o membro e para os admins — a cada despesa acima do limite. Não bloqueia.

## Telas

| Aba / tela | O que faz |
|---|---|
| **Início** | Saldo nas contas, entradas e saídas do mês, contas atrasadas e a pagar, faturas, gastos por categoria (barras). Alterna Família / Meus individuais. Botão + lança. |
| **Lançamentos** | Lista do mês agrupada por dia, filtro Todos/Família/Individuais. Toque edita ou exclui. |
| **A confirmar** | Sugestões vindas das notificações dos bancos. Toque abre o formulário preenchido; Salvar confirma, Descartar descarta. Se parecer pagamento de uma conta a pagar, oferece "Marcar essa conta como paga". |
| **A pagar** | Atrasadas, pendentes e pagas do mês. Toque em pendente: Pagar (gera o lançamento), Editar, Descartar. Nova conta: valor a definir, repete todo mês/ano ou em parcelas. |
| Ajustes › Contas e cartões | Contas com saldo; cartões com limite, fechamento, vencimento e repasses por membro. |
| Ajustes › Categorias | Despesas e receitas; criar, renomear, excluir. |

## Visão do mês

Entradas, saídas, por categoria, o que falta pagar, fatura a pagar — família e individual separados (individual respeita [visibilidade](../PERMISSOES.md)).

## Importação da planilha

Script único (não é tela), em duas etapas:

1. **No computador:** `python scripts/importacao/planilha-para-json.py <planilha.xlsx> <mapeamento.json> <linhas.json>` converte a cópia da planilha (em `_privado/`, nunca a original do OneDrive) em linhas normalizadas. As regras pessoais (grafias, categoria × favorecido, quais são parcelados) ficam em `_privado/importacao/mapeamento.json`, fora do git.
2. **Na VPS:** `npm run importar-planilha -w apps/api -- <familiaId> <linhas.json>` mostra a **prévia** (totais, pessoas, categorias novas) sem gravar. Com `--gravar`, importa numa transação.

O que vira o quê: cada linha é uma conta a pagar (paga ou em aberto, valor pode ser "a definir"); as pagas com valor ganham lançamento de origem `importacao`; parcelas da mesma dívida ficam no mesmo grupo. A pessoa da coluna "Responsável" é o membro de mesmo primeiro nome (cadastre antes). Recusa rodar duas vezes na mesma família. Um registro de auditoria resume o lote. Apague o `linhas.json` da VPS depois.

## Futuro

Mesada: transferência recorrente responsável → dependente.
