# Módulo Finanças

Origem: [design §7 e §7.1](../superpowers/specs/2026-12-15-cnt-organiza-design.md#7-modelo-de-domínio). Estado: **no ar (Fase 4)** — API e telas (Android e web). Contrato: plano `2026-12-15-fases-3-a-7-app-utilizavel.md`, seção "Contrato da API de finanças (frente C)".

## Conceitos

- **Conta financeira:** pessoal por padrão; **conjunta** opcional (habilitada pelo admin). Tipos: corrente, poupança, carteira digital, dinheiro. Tem **saldo inicial**; saldo atual = inicial + lançamentos confirmados.
- **Cartão de crédito:** tem dono, dia de fechamento e vencimento. Pode ficar **dentro de uma conta corrente ou poupança** (`contaVinculadaId`, contas que têm débito e crédito, como Nubank e Inter): na lista aparece embaixo da conta; no lançamento de despesa a pessoa escolhe a conta e depois **Débito** (sai do saldo da conta) ou **Crédito** (grava no cartão). Na conta, o interruptor "Tem cartão de crédito" cria, edita ou solta o cartão (soltar não apaga: ele vira avulso). O vínculo só aceita conta (não cartão) da mesma família que a pessoa vê por inteiro; conta excluída ou invisível → o cartão aparece avulso. Pode ser **repassado** a outro membro com **limite próprio**. Estourar limite gera alerta (usuário e admin), não bloqueio.
- **Lançamento:** valor, tipo (despesa, receita, transferência), data, descrição, **categoria**, **favorecido**, conta ou cartão, escopo (família/individual), **pago por**, origem (manual/notificação), parcela.
- **Nomes:** **conta** é só conta bancária, carteira ou cartão ("Contas e cartões"). O que se paga é um **compromisso**; cada data a pagar de um compromisso é um **vencimento** (tabela `conta_pagar`, aba "A pagar").
- **Compromisso** ([design](../superpowers/specs/2026-12-16-compromissos-design.md)): nome, para quem, valor (ou "a definir"), categoria, forma de pagamento, conta/cartão de onde sai, quem paga, família/individual. Três tipos:
  - **Uma vez:** um vencimento.
  - **Parcelado:** N parcelas mensais (2–120), todas geradas na criação; progresso "5/12".
  - **Recorrente** (todo mês ou todo ano): **sem prazo** (gera 12 meses / 2 anos à frente e completa com o tempo) ou **com prazo** (N meses/anos). No fim do prazo: **encerra**, **renova** (mesmo valor) ou **renova com reajuste** (próximo período com valor a definir; o dono recebe aviso e informa o valor novo, que preenche os vencimentos). A renovação acontece quando faltam 45 dias ou menos para o último vencimento.
  - **Datas:** tudo é contado a partir do 1º vencimento (dia 31 cai no último dia dos meses curtos e volta ao 31, também depois de renovar). Vencimentos **anteriores ao cadastro não são criados**, mas a numeração continua: um financiamento cadastrado no meio começa em "parcela 5 de 12". "Uma vez" é sempre criado, mesmo com data passada.
  - **Editar** vale para os vencimentos pendentes de hoje em diante, e só os campos que mudaram (um ajuste feito em um vencimento só não é desfeito) (pagos e atrasados ficam como estão). **Encerrar** para de gerar e descarta os pendentes de hoje em diante. Toda mudança de valor entra no **histórico de valores**.
- **Vencimento:** valor, data, status (pendente/paga/descartada), lembrete local antes. Pagar gera o lançamento. Também dá para editar só um vencimento.
- **Categorias:** lista padrão editável pela família. **Favorecido** é campo separado (proprietário, banco credor, loja).
- **Listas fixas** para método (PIX, boleto, crédito, débito, dinheiro), banco e categoria — sem texto livre.

## Regras

- **Cartão:** compra conta como gasto **no mês da compra**. Cada cartão (com dia de vencimento) tem **uma fatura por mês** em "A pagar" (`conta_pagar` com `cartao_id` e `fatura_mes`), criada e atualizada sozinha nas leituras (`faturas.ts`, `sincronizarFaturas`): valor = compras (despesas) − estornos (receitas no cartão) daquele ciclo + a **fatura inicial**. A compra cai na fatura pelo **dia de fechamento**: até o dia que fecha entra na fatura que fecha nesse mês; depois, na seguinte; vencimento depois do fechamento vence no mesmo mês, senão no seguinte (sem dia de fechamento: 7 dias antes do vencimento; dia 31 vira o último dia do mês). Pendente acompanha as compras (editar/excluir compra muda a fatura); a que zera fica **descartada** e volta se ganhar compra; **paga não muda**. A fatura não se edita, descarta nem exclui à mão (409): mexe-se nas compras.
- **Faturas já previstas** (cartão, tabela `cartao_fatura_prevista`): o valor de cada fatura futura que o app do banco mostra (compras de antes do app), por **mês do vencimento**. Entram na fatura daquele mês (vencimento no dia de vencimento do cartão) e **não são gasto**. No app: lista "Fatura jan/2027…" no cadastro do cartão (12 meses a partir da próxima fatura). Salvar o cartão pelo app grava a lista e zera a antiga "fatura inicial" (somada no mês dela). O valor digitado é só o de antes do app; quando a fatura do mês tem mais (compras lançadas no cartão) ou já foi paga, a linha mostra embaixo o "Total da fatura" (ou "Paga"), o mesmo valor de A pagar.
- **Fatura inicial** (antiga, só API): valor e vencimento de uma fatura em aberto (`fatura_inicial_cifrado`, `fatura_inicial_vencimento`); entra na fatura daquele vencimento e não é gasto.
- **Pagar a fatura** é **transferência** conta → cartão (não é gasto novo: as compras já contaram) e exige a conta de onde sai (padrão: a conta onde o cartão fica). O saldo da conta pode ficar **negativo** (ex.: pagar antes do salário entrar).
- **Parcelas:** 1 = à vista. O valor informado é o **total** (dividido; os centavos que sobram vão na 1ª: R$ 100 em 3× = 33,34 + 33,33 + 33,33) ou o **de cada parcela**. Uma parcela por mês, cada uma na fatura do seu mês. **Compra antiga:** "parcela desta data" N grava só da parcela N em diante (as anteriores já foram pagas).
- **Transferência** entre contas não é gasto nem receita.
- **Atrasadas** são destacadas e pedem pagar ou descartar.
- Todo lançamento confirmado é editável e excluível (exclusão lógica).

## API

Prefixo `/api/familias/:fid`, autenticação `Bearer`. Código em `apps/api/src/modulos/financas/`. Valores sempre **inteiros em centavos** (`...Centavos`), cifrados no banco; datas `AAAA-MM-DD`; mês `AAAA-MM` (padrão: mês atual no fuso de São Paulo). Listas fixas (`BANCOS`, `METODOS`, `TIPOS_CONTA` e outras) em `packages/shared/src/financas.ts` — a API mantém uma cópia em `listas.ts` (roda JavaScript compilado; um teste garante que são iguais).

| Rota | Faz |
|---|---|
| `GET /categorias` | Lista; família sem nenhuma categoria recebe a lista padrão na hora |
| `POST /categorias`, `PATCH/DELETE /categorias/:id` | Admin ou adulto; exclusão lógica |
| `GET /contas?mes` | Contas visíveis com `saldoCentavos`; cartão traz `limiteCentavos`, `usadoNoMesCentavos`, `repasses` e `contaVinculadaId`, `faturaInicialCentavos` e `faturaInicialVencimento` (aceito também em `POST`/`PATCH /contas`) |
| `POST /contas`, `PATCH/DELETE /contas/:id` | Dono, admin ou dev altera; `conjunta` e troca de dono só admin |
| `PUT /contas/:id/repasses` | Substitui os repasses do cartão: `[{membroId, limiteCentavos}]` (dono ou admin) |
| `PUT /contas/:id/faturas-previstas` | Substitui as faturas previstas do cartão: `[{mes: "AAAA-MM", valorCentavos}]` (dono, admin ou dev; mês repetido → 400). `GET /contas` traz `faturasPrevistas` e `faturas` (total e status de cada fatura do cartão, sincronizadas antes) |
| `GET /lancamentos?mes&contaId&categoriaId&escopo` | Lançamentos visíveis do mês |
| `POST /lancamentos` | Cria; `parcelas>1` gera o grupo, uma por mês: `valorE` = `parcela` (padrão, `valorCentavos` é cada parcela) ou `total` (divide; resto na 1ª); `parcelaInicial` = N grava só da parcela N em diante, a N na `data` |
| `PATCH/DELETE /lancamentos/:id` | Dono, admin ou dev; exclusão lógica |
| `GET /contas-pagar?mes&status`, `GET /contas-pagar/atrasadas` | Lista (sem `mes`: todas) |
| `POST /contas-pagar` | Cria; `recorrencia=mensal` gera 12 ocorrências, `anual` gera 2; `parcelas>1` gera N |
| `PATCH /contas-pagar/:id?aplicar=esta\|futuras` | Edita uma ou ela + as pendentes seguintes do grupo. Data nova com `futuras`: as seguintes ficam no mesmo dia, um passo depois da outra; se for de compromisso, a data vira a âncora dele (`inicio` + `ancoraNumero`) e os vencimentos ainda não criados também seguem o dia novo. Remarcar um "uma vez" atualiza o compromisso. Pagas não mudam. Paga ou descartada → 409 (edite o lançamento) |
| `POST /contas-pagar/:id/pagar` | Cria o lançamento (`origem=conta_pagar`) e marca paga, numa transação. Fatura de cartão: lançamento é **transferência** `contaId` → cartão, sem categoria; sem conta → 400 |
| `POST /contas-pagar/:id/descartar`, `DELETE /contas-pagar/:id` | Descarta pendente / exclusão lógica. Fatura de cartão (e `PATCH`) → 409 |
| `GET /compromissos`, `GET /compromissos/:id` | Lista (com `proximoVencimento`) / detalhe com `historico` e `vencimentos`. Leituras de compromissos, contas a pagar e resumo geram os vencimentos que faltam e as renovações (idempotente) |
| `POST /compromissos` | Cria (`tipo` unico/parcelado/recorrente, `inicio`, `periodicidade`, `parcelas` = prazo, `aoTerminar` encerrar/renovar/reajustar) |
| `PATCH /compromissos/:id` | Edita; propaga aos vencimentos pendentes com data ≥ hoje |
| `POST /compromissos/:id/valor` | Valor novo depois do reajuste (409 se não está esperando): preenche os vencimentos sem valor dos períodos renovados |
| `POST /compromissos/:id/encerrar`, `DELETE /compromissos/:id` | Encerra / exclusão lógica; ambos descartam os pendentes de hoje em diante |
| `GET /resumo?mes` | Entradas, saídas e por categoria (família e individual), a pagar, atrasadas, faturas, saldos |

Rotas do dev: `GET /api/dev/familias` (famílias com membros), `GET /api/dev/lixeira?entidade&familiaId&pagina` (excluídos decifrados), `POST /api/dev/usuarios/:id/resetar-senha`; `POST /api/dev/reativar` aceita as entidades de finanças. Todo acesso do dev a dados de família é auditado (`acesso_dev`).

### Visibilidade

- Lançamento e conta a pagar `escopo=familia`: todos os membros. `individual`: dono + quem [`podeVer`](../PERMISSOES.md) o dono. Fora da visão → 404.
- Conta pessoal: dono + quem `podeVer` o dono + (cartão) membro com repasse, que só vê o próprio repasse: a API devolve o cartão com `parcial: true`, sem saldo e com o limite e o uso do mês **dele**; o cartão não entra nas faturas nem na lista de contas do resumo dessa pessoa. Conjunta: todos.
- Lançamento da família numa conta que a pessoa não vê: o gasto aparece, mas sem a conta (`contaId` nulo); filtrar por essa conta → 400.
- "A vê B" é só leitura: A não paga, edita nem descarta conta individual de B (403). Conta a pagar da família qualquer adulto paga.
- O dev vê tudo (suporte), sempre auditado.

### Alerta de limite

Despesa em cartão repassado que deixa o uso do mês do membro **acima** do limite do repasse gera aviso (`tipo=limite_cartao`) para o membro e para os admins — a cada despesa acima do limite. Não bloqueia.

## Telas

| Aba / tela | O que faz |
|---|---|
| **Início** | Saldo nas contas, entradas e saídas do mês, contas atrasadas e a pagar, faturas, gastos por categoria (barras). Alterna Família / Meus individuais. Botão + lança. |
| **Lançamentos** | Lista do mês agrupada por dia, filtro Todos/Família/Individuais. Toque edita ou exclui. Os vencimentos pendentes do mês aparecem em cinza como **previsto** (ou em vermelho, **atrasado**) e não entram em total nenhum; tocar leva a "A pagar". |
| **A pagar** | Vencimentos do mês: atrasados, pendentes e pagos. Aviso "renovou: informe o valor novo". Toque em pendente abre a folha do vencimento: "Editar" no topo à direita (data ou valor, só este ou "Aplicar às próximas"); Ver compromisso e Descartar; botão "Pagar" fixo embaixo (gera o lançamento). + e a linha "Novo compromisso" criam um compromisso. |
| Compromissos (barra lateral, Ajustes e topo de "A pagar") | Ativos e encerrados com o prazo ("Todo mês por 12 meses · renova com reajuste depois de 12/2027") e o próximo vencimento. Linha "Novo compromisso" no topo da lista (além de "Adicionar"). Toque: valor, prazo, próximos vencimentos (até 12, cada um abre a edição de data e valor, só dele ou dele e dos próximos), histórico de valores, valor novo, Editar, Encerrar, Excluir. |
| Ajustes › Contas e cartões | Contas com saldo; cartões com limite, fechamento, vencimento e repasses por membro. |
| Ajustes › Categorias | Despesas e receitas; criar, renomear, excluir. |

## Visão do mês

Entradas, saídas, por categoria, o que falta pagar, fatura a pagar — família e individual separados (individual respeita [visibilidade](../PERMISSOES.md)).

## Importação da planilha

Script único (não é tela), em duas etapas:

1. **No computador:** `python scripts/importacao/planilha-para-json.py <planilha.xlsx> <mapeamento.json> <linhas.json>` converte a cópia da planilha (em `_privado/`, nunca a original do OneDrive) em linhas normalizadas. As regras pessoais (grafias, categoria × favorecido, quais são parcelados) ficam em `_privado/importacao/mapeamento.json`, fora do git.
2. **Na VPS:** `npm run importar-planilha -w apps/api -- <familiaId> <linhas.json>` mostra a **prévia** (totais, pessoas, categorias novas) sem gravar. Com `--gravar`, importa numa transação.

O que vira o quê: cada linha é uma conta a pagar (paga ou em aberto, valor pode ser "a definir"); as pagas com valor ganham lançamento de origem `importacao`; parcelas da mesma dívida ficam no mesmo grupo. A pessoa da coluna "Responsável" é o membro de mesmo primeiro nome (cadastre antes). Recusa rodar duas vezes na mesma família. Um registro de auditoria resume o lote. Apague o `linhas.json` da VPS depois.

## Ajuste pelo suporte (saldo de hoje e faturas previstas)

Quando a família pede para o suporte lançar os números de partida: na VPS, `npm run ajustar-financas -w apps/api` lista as famílias; `-- <familiaId>` lista contas e cartões (id, saldo, dias, faturas previstas); `-- <familiaId> <ajuste.json>` mostra a **prévia** e `--gravar` grava. O `ajuste.json` (`{"saldos": {"<contaId>": centavosHoje}, "faturas": {"<cartaoId>": {"AAAA-MM": centavos}}}`) fica só na VPS e é apagado depois. O saldo informado é o de **hoje**: o saldo inicial vira saldo de hoje − lançamentos já feitos. As faturas substituem a lista do cartão (e tiram a "fatura inicial"). Autoria da conta de suporte; acesso e cada mudança auditados.

## Futuro

Mesada: transferência recorrente responsável → dependente.
