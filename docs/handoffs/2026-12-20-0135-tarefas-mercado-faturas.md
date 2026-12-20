# Handoff — Tarefas/Mercado, lançamento só manual e faturas do cartão

**Data:** 2026-12-20 01:35 · **Branch:** `main` (este handoff em `docs/deploy-48-handoff`) · **Último commit na main:** `87ddcb9`

## Objetivo da sessão

Atender pedidos do Robson em sequência (19 e 20/12), entregando e publicando cada um:

1. Compromissos: remarcar datas (esta ou esta e as próximas), caminho visível para criar, teclado sem cobrir campos (#38).
2. Folha do vencimento: "Editar" no topo, "Pagar" fixo embaixo (#40).
3. Tarefas com vários responsáveis e o tipo **Mercado** (#42).
4. Remover a leitura de notificações dos bancos: todo lançamento é manual (#44, ADR 0006, APK build 55).
5. Mercado: itens com chave liga/desliga, ícones genéricos, editar/excluir item, data "Quando" tocável (#46).
6. Finanças: faturas do cartão em "A pagar", pagar fatura desconta da conta, parcelas por valor total ou por parcela, compra antiga, fatura em aberto no cartão (#48).

## Estado atual

Tudo mergeado na `main`, publicado e no ar (API na VPS com migrações até `0011_faturas_cartao`, site, OTA 0.5.0 `0bf400b5`; último APK: 0.5.0 build 55). `/api/saude` ok, pm2 `online` sem restarts instáveis. Testes: API 243, mobile 34, shared 64; lint e verificar ok.

Como funciona o que entrou por último (detalhes em `docs/modulos/financas.md` e `docs/modulos/tarefas.md`):

- **Faturas** (`apps/api/src/modulos/financas/faturas.ts`): uma `conta_pagar` por cartão e mês de vencimento (`cartao_id` + `fatura_mes`, índice único), sincronizada nas leituras (`sincronizarFaturas`, chamada em `contasPagarVisiveis`). Compra cai na fatura pelo dia de fechamento (`vencimentoDaFatura`). Valor = despesas − estornos + fatura inicial. Pendente acompanha; zerada → descartada (volta se ganhar compra); paga não muda. Editar/descartar/excluir fatura à mão → 409.
- **Pagar fatura**: transferência conta → cartão (não é gasto novo); exige a conta; saldo pode ficar negativo.
- **Parcelas** (`POST /lancamentos`): `valorE` `total`|`parcela` (resto na 1ª) e `parcelaInicial` (compra antiga). App mostra prévia "3× R$ 33,33 (1ª R$ 33,34) = R$ 100,00".
- **Mercado**: 140 ícones Fluent Emoji (MIT) em `apps/mobile/assets/mercado`, escolhidos pelo nome (`iconeSugerido`), pela categoria ou à mão (`icone_cifrado`). Tela "Escolher itens" com toggles salvos na hora.

## Arquivos tocados

- API: `modulos/financas/{faturas,contas-pagar,contas,lancamentos,compromissos,compromissos-regras}.ts`, `modulos/tarefas/{mercado,tarefas}.ts`, `db/schema.ts`, migrações `0008`–`0011`; testes `financas-faturas`, `financas-*`, `tarefas-mercado`.
- App: `app/(app)/(abas)/tarefas/{compra,escolher,mercado-itens,mercado-listas}.tsx`, `componentes/tarefas/{FolhaProduto,IconeItem,FolhaTarefa}.tsx`, `lib/mercadoIcones*.ts`, `componentes/FormLancamento.tsx`, `app/(app)/contas.tsx`, `app/(app)/(abas)/financas/pagar.tsx`; leitor de notificações removido (`modules/`, `lib/leitor*`, `packages/shared/src/leitores.ts`).
- UI: `packages/ui/src/Linha.tsx` (`esquerda`, `aoSegurar`).
- Docs: `modulos/financas.md`, `modulos/tarefas.md`, `BANCO.md`, `DESIGN-SYSTEM.md`, `DEPLOY.md`, `decisoes/0006-sem-leitura-de-notificacoes.md`, sessões 19 e 20/12.

## Decisões tomadas

- Robson: tarefa com vários responsáveis, **um conclui para todos**.
- Robson: remover a leitura de notificações; todo lançamento manual (ADR 0006).
- Robson ("pode fazer do seu jeito"): ícones genéricos embutidos (Fluent Emoji, MIT), automáticos pelo nome, com escolha manual; toggles que salvam na hora; editar segurando o item ou tocando no ícone.
- Robson cancelou: seletor de unidade à vista (já existe), contas a pagar dentro de Tarefas, notificação fixa/widget do mercado.
- Robson aprovou o desenho das faturas (fatura automática por fechamento, pagar = transferência, parcelas total/parcela com resto na 1ª, fatura inicial que não é gasto, compra antiga a partir da parcela N).
- Claude: fatura sincronizada na leitura (idempotente, como os vencimentos de compromissos) em vez de gatilho na escrita; fatura não editável à mão (a fonte é a compra); fatura paga não muda; sem dia de fechamento, fecha 7 dias antes do vencimento; no app, dia de vencimento passa a ser obrigatório para cartão.

## O que foi tentado e não funcionou

- `git add` com caminho inexistente aborta o add inteiro (aconteceu no #44; precisou de 2º commit). Conferir caminhos antes.
- Em "Escolher itens", recarregar e resetar o estado depois de editar um produto apagava as escolhas na tela (o servidor tinha tudo). Corrigido: depois de editar produto só recarrega, sem resetar.
- Lint barra `require()`: o mapa de imagens gerado (`mercadoIconesImagens.ts`) tem `eslint-disable` só para essa regra (React Native exige `require` estático).

## Próximos passos

1. Robson testar no celular (nada disso foi testado em aparelho, só no navegador local): faturas, pagar fatura, parcelas, fatura em aberto, toggles e ícones do mercado.
2. Robson informar saldo atual de cada conta e a fatura em aberto de cada cartão (Contas e cartões → tocar no cartão). Compras de cartão já lançadas antes de hoje somam na fatura: se a "fatura em aberto" já incluir alguma, não lançar de novo.
3. Possíveis melhorias (só se o Robson pedir): compra lançada num ciclo de fatura já paga não muda a fatura paga (hoje fica de fora); resumo do Início ainda mostra "usado no mês" do cartão, não a fatura.
4. Robson disse que vai listar outras melhorias do app.

## Pendências criadas

Nenhuma.
