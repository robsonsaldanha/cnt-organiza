# 0001 — App nativo com Expo

**Data:** 2026-12-15 · **Status:** aceita · **Quem decidiu:** Robson (escolha do nativo), Claude (Expo)

## Contexto

O app precisa ler notificações dos apps de banco para sugerir lançamentos. Também precisa de um site com login.

## Decisão

App nativo com **Expo (React Native) + Expo Router**, gerando APK Android e build web do mesmo código. Distribuição por APK direto (sem Play Store por enquanto). Atualizações JS por OTA (`expo-updates` com servidor próprio na VPS).

## Alternativas

- **App web instalável (PWA):** um código, atualização instantânea, mas **não lê notificações de outros apps**. Descartada.
- **Laravel com telas no servidor:** descartada pelo Robson.
- **Nativo + site separado:** dois produtos para manter. Evitado com Expo web.

## Consequências

- Mudanças nativas exigem novo APK; o resto chega por OTA. (O leitor de notificações, motivo original do app nativo, saiu em 2026-12-19: [0006](0006-sem-leitura-de-notificacoes.md).)
- Os componentes do cnt-front-end (CSS) não são reaproveitados direto: portamos os tokens.
- Publicar na Play Store no futuro exige justificar o acesso a notificações.
