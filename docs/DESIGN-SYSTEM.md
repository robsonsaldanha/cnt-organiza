# Design system

Origem: [design §6](superpowers/specs/2026-12-15-cnt-organiza-design.md#6-visual-robson--claude).

## Princípio

**Aparência iOS no Android**, com a identidade da CNT. Nada de Material Design.

## Base: cnt-front-end

O [`cnt-front-end`](https://github.com/robsonsaldanha/cnt-front-end) é CSS/HTML; React Native não usa CSS. Por isso portamos os **tokens** para `packages/ui` e reconstruímos os componentes no padrão iOS.

Tokens portados (nomes mantidos, sem o prefixo `--cnt-`):

- Cores por tema (`claro`, `escuro`) e marca: `fundo`, `superficie`, `superficie-2`, `borda`, `borda-forte`, `sobreposicao`, `texto`, `texto-suave`, `texto-desativado`, `primaria` (+ `-hover`, `-ativa`, `-suave`, `-contraste`), `sucesso`, `alerta`, `perigo`, `info` (+ `-suave`, `-contraste`).
- Tipografia, espaçamento, raio, sombra, movimento (de `_fundacao/nucleo/tokens.css`).
- Tema `auto` segue o sistema.

## Componentes previstos (Fase 3)

Tab bar inferior com blur · navegação em pilha com gesto de voltar · large titles · listas agrupadas (inset grouped) · toggle iOS · folha (bottom sheet) com alça · swipe-to-action em linhas (editar/excluir) · haptics · campos e teclado numérico de valor · selos de status.

## Web

Mesmo visual; em tela larga, painéis (dev, usuários) usam layout de desktop com sidebar inspirada no `base-sidebar` do cnt-front-end.

## Estado

Planejado (Fase 3).
