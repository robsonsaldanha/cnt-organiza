# OTA: atualizar o app Android sem novo APK

- **Criada:** 2026-12-15
- **Área:** deploy / app
- **Prioridade:** média

## O que é

Hoje toda mudança no app Android exige baixar e instalar um APK novo (Ajustes › Baixar app). O plano é usar `expo-updates` com servidor próprio na VPS (protocolo Expo Updates, manifesto assinado) para que telas e leitores de bancos atualizem sozinhos.

## Por que ficou para depois

Servidor de updates próprio exige assinatura de código dos pacotes, versionamento por `runtimeVersion` e testes no aparelho. Não bloqueia o uso: o APK novo instala por cima do antigo mantendo os dados (mesma chave de assinatura).

## Como fechar

1. `npx expo install expo-updates`, `runtimeVersion: { policy: "appVersion" }`, `updates.url` = `https://organiza.cntoficial.com.br/api/app/updates`.
2. Rota na API que serve manifesto + assets de `expo export` (protocolo v1), com assinatura RSA (chave fora do repo).
3. Script `scripts/publicar-ota.sh`.
4. Testar no aparelho do Robson.
