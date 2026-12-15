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

## Componentes (`packages/ui`)

| Componente | Uso |
|---|---|
| `ProvedorTema`, `useTema()` | Tema claro/escuro seguindo o sistema; `cor` = paleta ativa |
| `Tela` | Tela com large title, ação à direita, puxar para atualizar, largura máxima 720 (web) |
| `Grupo`, `Linha` | Lista agrupada inset; linha com ícone em quadrado colorido, subtítulo, valor, seta, ação destrutiva |
| `Botao` | Estilos `cheio`, `tingido`, `simples`, `perigo`; estado carregando |
| `Campo` | Campo com rótulo, ajuda e erro |
| `Interruptor` | Toggle iOS (verde) |
| `Selo` | Selo de status por tom |
| `Folha` | Bottom sheet com alça, "Cancelar" e ação; na web vira painel centralizado |
| `Segmentos` | Controle segmentado |
| `Carregando`, `Vazio`, `Faixa` | Estados de carregamento, vazio e faixa de aviso (info/alerta/perigo/sucesso) |
| `Texto` | Escala tipográfica iOS (`titulo1`, `destaque`, `corpo`, `nota`...) |

No app (`apps/mobile/src/componentes`): `Seletor` (lista de escolha numa folha), `CampoLinha`/`CampoValor` (campos em linha e valor grande em R$), `FormLancamento`, `FormContaPagar`, `SeletorMes`, `BotaoMais`, `SenhaTemporaria`.

## Navegação

Tab bar inferior (Início, Lançamentos, A confirmar com contador, A pagar, Ajustes) e pilha com gesto de voltar para as telas internas (contas, categorias, usuários, visibilidade, notificações, painel de suporte).

## Web

Mesmo visual e mesmo código (react-native-web). Telas centralizadas com largura máxima; o painel de suporte usa 980 px.

## Estado

No ar (Fase 3).
