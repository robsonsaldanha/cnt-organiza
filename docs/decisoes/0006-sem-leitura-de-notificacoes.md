# 0006 — Sem leitura de notificações: todo lançamento é manual

**Data:** 2026-12-19 · **Status:** aceita · **Quem decidiu:** Robson

## Contexto

O app Android lia as notificações dos bancos escolhidos, interpretava no aparelho e mandava uma *sugestão* para "A confirmar". Na prática as notificações não estavam sendo lidas, e o Robson preferiu tirar a função.

## Decisão

Todo lançamento é manual. Saem: módulo nativo `leitor-notificacoes`, tela "Notificações dos bancos", aba e selo "A confirmar", leitores em `packages/shared` e as rotas `/sugestoes` da API.

Ficam: a tabela `sugestao` e seus dados (nada é apagado de verdade), a origem `notificacao` nos lançamentos antigos e a subchave HMAC de deduplicação (sem uso).

## Consequências

- Endereços antigos (`/confirmar`, `/financas/confirmar`) levam a Lançamentos.
- O pedido de "Acesso a notificações" só some do Android com o próximo APK; até lá o app já não usa (a atualização automática tira o código que lia).
- Voltar a ler notificações exigiria refazer o módulo nativo (histórico no git).
