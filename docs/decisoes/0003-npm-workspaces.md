# 0003 — Monorepo com npm workspaces

**Data:** 2026-12-15 · **Status:** aceita · **Quem decidiu:** Claude

## Contexto

O design previa pnpm. A máquina de desenvolvimento tem Node 24 + npm, sem pnpm.

## Decisão

**npm workspaces**: `apps/*` e `packages/*`.

## Alternativas

- **pnpm:** mais rápido, mas exige instalar em cada computador e configurar `node-linker=hoisted` para o Expo.

## Consequências

Nenhuma ferramenta extra para trabalhar em outro computador. Trocar para pnpm depois é simples se a instalação ficar lenta.
