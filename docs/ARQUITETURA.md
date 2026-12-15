# Arquitetura

Origem: [design §4–5](superpowers/specs/2026-12-15-cnt-organiza-design.md#5-arquitetura-claude).

## Monorepo (npm workspaces)

```
apps/
  api/        Node + TypeScript, Fastify, Drizzle ORM (MySQL), Zod
  mobile/     Expo + Expo Router → APK Android e build web
packages/
  ui/         design system iOS em React Native (tokens do cnt-front-end)
  shared/     tipos, schemas Zod, leitores de notificação bancária
docs/         cérebro do projeto
scripts/      verificadores (links, skills) e utilitários
.claude/skills/  skills organiza-*
```

## Por que app nativo

Ler notificações de outros apps (bancos) exige código nativo Android. Expo gera app e web do mesmo código; atualizações só de JS chegam por OTA. Ver [ADR 0001](decisoes/0001-app-nativo-expo.md).

## Servidor (VPS)

- Acesso: `ssh cnt-vps` (host e porta só na config SSH local).
- nginx: serve o build web estático e faz proxy de `/api` para a API.
- API sob systemd (ou pm2).
- MySQL existente: banco e usuário exclusivos do projeto (`@'localhost'`).
- Servidor de atualizações OTA compatível com `expo-updates`.
- Domínio proposto: `organiza.cntoficial.com.br` (a confirmar na Fase 7).

## Fluxo de uma requisição

App/Web → HTTPS → nginx → API (`/api/...`) → valida sessão → checa permissão (papel + visibilidade) → decifra/cifra campos com a chave da família → MySQL → grava auditoria.

## Estado

Fase 1: só esqueletos dos workspaces. Código real a partir da Fase 2.
