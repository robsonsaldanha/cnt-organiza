# Módulo Finanças

Origem: [design §7 e §7.1](../superpowers/specs/2026-12-15-cnt-organiza-design.md#7-modelo-de-domínio). Estado: **API no ar (Fase 4)** — telas no app em andamento. Contrato: plano `2026-12-15-fases-3-a-7-app-utilizavel.md`, seção "Contrato da API de finanças (frente C)".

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
| `PATCH /contas-pagar/:id?aplicar=esta\|futuras` | Edita uma ou ela + as pendentes seguintes do grupo (vencimento só com `esta`) |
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
- Conta pessoal: dono + quem `podeVer` o dono + (cartão) membro com repasse, que só vê o próprio repasse. Conjunta: todos.
- Sugestão: quem recebeu; se a conta for conjunta ou cartão repassado, todos que usam a conta. Ao confirmar, o lançamento fica no nome de quem recebeu.
- O dev vê tudo (suporte), sempre auditado.

### Alerta de limite

Despesa em cartão repassado que deixa o uso do mês do membro **acima** do limite do repasse gera aviso (`tipo=limite_cartao`) para o membro e para os admins — a cada despesa acima do limite. Não bloqueia.

## Visão do mês

Entradas, saídas, por categoria, o que falta pagar, fatura a pagar — família e individual separados (individual respeita [visibilidade](../PERMISSOES.md)).

## Importação da planilha

Script único (não é tela) que importa histórico, recorrentes e parcelas em aberto da planilha do Robson (cópia em `_privado/`, fora do git), normalizando grafias e separando categoria × favorecido. Revisão do Robson antes de gravar.

## Futuro

Mesada: transferência recorrente responsável → dependente.
