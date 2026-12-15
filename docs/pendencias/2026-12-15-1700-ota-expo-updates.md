---
titulo: OTA — atualizar o app Android sem novo APK
status: fechada
prioridade: media
criada: 2026-12-15
modulo: infra
branch:
fechada_em: 2026-12-15
---

## Contexto

Hoje toda mudança no app Android exige baixar e instalar um APK novo (Ajustes › Baixar app no site). Instalar por cima mantém os dados (mesma chave de assinatura). O design prevê `expo-updates` com servidor próprio na VPS, para telas e leitores de bancos atualizarem sozinhos.

Ficou para depois porque exige assinatura de código dos pacotes, versionamento por `runtimeVersion` e teste no aparelho. Não bloqueia o uso.

## O que precisa ser feito

1. `npx expo install expo-updates`, `runtimeVersion: { policy: "appVersion" }`, `updates.url` = `https://organiza.cntoficial.com.br/api/app/updates`.
2. Rota na API que serve manifesto + assets de `expo export` (protocolo Expo Updates v1), com assinatura RSA (chave fora do repo).
3. Script `scripts/publicar-ota.sh`.
4. Testar no aparelho do Robson.

## Resolução

Feito no PR #10: servidor próprio de atualizações assinadas (`/api/app/atualizacoes`), pergunta ao abrir, obrigatória automática e aviso de APK novo. Ver [ADR 0004](../decisoes/0004-atualizacoes-do-app.md). Falta só o teste no aparelho (próximos passos do handoff).
