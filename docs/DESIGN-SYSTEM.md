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

| Componente                     | Uso                                                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `ProvedorTema`, `useTema()`    | Tema claro/escuro seguindo o sistema; `cor` = paleta ativa                                                                               |
| `Tela`                         | Tela com large title, ação à direita, puxar para atualizar. Celular e site estreito: largura máxima 720; site no PC: ocupa a janela toda |
| `Colunas`                      | Divide o conteúdo em colunas no site em tela de PC (quantas couberem, mínimo por coluna); empilhado no celular                           |
| `useLayout`                    | Forma da tela: `largo` (site ≥ 900 px: barra lateral só com ícones) e `amplo` (≥ 1280 px: barra lateral com nomes)                       |
| `Grupo`, `Linha`               | Lista agrupada inset; linha com ícone em quadrado colorido, subtítulo, valor, seta, ação destrutiva                                      |
| `Botao`                        | Estilos `cheio`, `tingido`, `simples`, `perigo`; estado carregando                                                                       |
| `Campo`                        | Campo com rótulo, ajuda e erro                                                                                                           |
| `Interruptor`                  | Toggle iOS (verde)                                                                                                                       |
| `Selo`                         | Selo de status por tom                                                                                                                   |
| `Folha`                        | Bottom sheet com alça, "Cancelar" e ação; na web vira painel centralizado                                                                |
| `Segmentos`                    | Controle segmentado                                                                                                                      |
| `Carregando`, `Vazio`, `Faixa` | Estados de carregamento, vazio e faixa de aviso (info/alerta/perigo/sucesso)                                                             |
| `Texto`                        | Escala tipográfica iOS (`titulo1`, `destaque`, `corpo`, `nota`...)                                                                       |

No app (`apps/mobile/src/componentes`): `Seletor` (lista de escolha numa folha), `CampoLinha` (campo em linha), `CampoValor` (valor grande em R$, digitado em centavos como app de banco: "2" → 0,02, "205" → 2,05), `CampoData` (data digitável só com números, barras automáticas, e ícone que abre um calendário logo abaixo), `FormLancamento`, `FormContaPagar`, `FormCompromisso`, `FolhaCompromisso`, `SeletorFinancas`; em `src/lib`, `lembretes.ts` (lembretes locais por origem, `agendarLembretes("tarefas" | "fitness", itens)`, apagados ao sair), `SeletorMes`, `BotaoMais`, `SenhaTemporaria`.

## Navegação

Tab bar inferior por módulo: **Início · Finanças · Tarefas · Fitness · Ajustes**. Finanças (`/financas/...`) junta Lançamentos, A confirmar e A pagar com um seletor no topo (`SeletorFinancas`; contador de "A confirmar" no ícone da aba); os endereços antigos (`/lancamentos`, `/confirmar`, `/pagar`) redirecionam. No PC a barra lateral mostra cada tela separada. Pilha com gesto de voltar para as telas internas (contas, categorias, usuários, visibilidade, notificações, painel de suporte).

## Web

Mesmo visual e mesmo código (react-native-web). Telas centralizadas com largura máxima; o painel de suporte usa 980 px.

## Estado

No ar (Fase 3).

## Site no PC

- Abaixo de 900 px o site é igual ao app (abas embaixo).
- A partir de 900 px: **barra lateral fixa** à esquerda em todas as telas logadas ([`BarraLateral`](../apps/mobile/src/componentes/BarraLateral.tsx)), com as abas principais e atalhos de cadastros; o conteúdo ocupa o resto da janela e se divide em colunas (`Colunas`).
- O site pode ser instalado como app no PC (Chrome/Edge › Instalar), com o ícone e janela própria (`apps/mobile/public/manifest.webmanifest`).

## Ícone

Gerado a partir da logo CNT (selo dourado sobre azul-marinho `#004267`) por [`scripts/icones/gerar-icones.py`](../scripts/icones/gerar-icones.py): ícone do app, ícone adaptativo e monocromático do Android, favicon e ícones do site. Trocou a logo? Substitua `scripts/icones/cnt-logo*.png` e rode o script. Ícone do Android é parte nativa: exige APK novo (suba `expo.version`).
