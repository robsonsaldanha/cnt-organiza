# Handoff — Atualizações automáticas, ícone CNT, site para PC e importação

**Data:** 2026-12-15 16:29 · **Branch:** `main` · **Último commit:** `ba4fe97` (PR #13)

## Objetivo da sessão

Depois das fases 3–7 no ar: importar a planilha do Robson, fazer o app Android se atualizar sozinho, colocar o ícone com a logo CNT e adaptar o site para uso no PC.

## Estado atual

- **No ar:** API, site (https://organiza.cntoficial.com.br) e APK **0.2.0 (build 10)**, todos a partir da `main`.
- **Família do Robson criada**, com Robson (admin) e Samila. Conta de suporte ativada.
- **Planilha importada em produção** (contas a pagar, histórico de lançamentos e parcelas em aberto), com backup do banco antes. Arquivo temporário apagado da VPS. Uma segunda importação é recusada pelo próprio comando.
- **Atualizações automáticas do app** (PR #10, [ADR 0004](../decisoes/0004-atualizacoes-do-app.md)):
  - código: `bash scripts/publicar-ota.sh [--obrigatoria] [--mensagem "..."]` — o app pergunta ao abrir; obrigatória atualiza sozinha;
  - parte nativa: subir `expo.version` + `bash scripts/publicar-apk.sh <id> [--obrigatoria]`.
  - Testado: manifesto assinado e arquivos pelo domínio (assinatura válida, hashes 28/28). **Não testado no aparelho ainda.**
- **Ícone** a partir da logo CNT (selo dourado sobre azul-marinho), gerado por `scripts/icones/gerar-icones.py` (PR #12).
- **Site no PC** (PR #12): barra lateral fixa ≥ 900 px (só ícones até 1280 px), conteúdo na janela toda com `Colunas`; abaixo de 900 px igual ao app. Instalável como app no Chrome/Edge (manifesto com tipo certo no nginx, PR #13). Testado no navegador em 600, 1100, 1440, 1600 e 1920 px.
- **Testes:** API 139, app 8, shared 16. Lint, typecheck e `npm run verificar` limpos.

## Arquivos tocados

- API: `src/modulos/app/atualizacoes.ts` (novo), `src/modulos/app/rotas.ts` (`/api/app/android/versao`, `build`/`minimoBuild`), `src/config.ts` (`OTA_DIR`, `OTA_CHAVE_PRIVADA`, `URL_PUBLICA`), `src/app.ts` (cache dos arquivos de atualização); testes `atualizacoes.test.ts`, `app-android.test.ts`.
- App: `componentes/Atualizador.tsx`, `lib/atualizacao.ts`, `componentes/BarraLateral.tsx`, `componentes/Marca.tsx`, `app/_layout.tsx`, `app/(app)/_layout.tsx`, abas `_layout`, `inicio`, `ajustes`; `app.json` (expo-updates, versão 0.2.0); `certs/certificate.pem`; `assets/` e `public/` (ícones, manifesto).
- UI: `packages/ui/src/Layout.tsx` (`useLayout`, `Colunas`), `Tela.tsx`.
- Scripts: `publicar-ota.sh` (novo), `publicar-apk.sh` (`--obrigatoria`), `publicar-web.sh` (ícones e manifesto), `icones/`.
- Infra/docs: `infra/nginx/…conf`, `DEPLOY.md`, `SEGURANCA.md`, `DESIGN-SYSTEM.md`, ADR 0004, skill `organiza-deploy`.
- VPS: chave das atualizações em `~/.config/cnt-organiza/ota-chave.pem` (600) e `OTA_CHAVE_PRIVADA` no `.env` da API; pasta `/var/www/cnt-organiza-web/ota/`. Cópia da chave em `_privado/ota-chaves/`.

## Decisões tomadas

- **Robson:** atualização pergunta ao abrir; "Agora não" sem erro; obrigatória automática. Ícone com a logo CNT. Site ocupa a janela do PC e se ajusta a qualquer tamanho. Importação aprovada após a prévia.
- **Claude:** servidor de atualizações próprio (sem EAS), manifestos assinados; `runtimeVersion` = versão do app (garante compatibilidade ao recusar); obrigatória pulada continua valendo; APK obrigatório via `minimoBuild`. Ícone sobre o azul-marinho da marca (`#004267`); cor primária do app mantida. Barra lateral fixa na área logada inteira (não só nas abas).

## O que foi tentado e não funcionou

- Certificado público barrado pelo `*.pem` do `.gitignore` → exceção só para `apps/mobile/certs/certificate.pem`.
- `publicar-ota.sh` com caminho absoluto no `require` falhava no Git Bash → caminho relativo.
- Primeira barra lateral (como `tabBar` das abas) sumia nas telas internas → virou navegação própria em `(app)/_layout`.
- Primeira cópia do APK 0.2.0 para a VPS caiu no meio → repetida e conferida por SHA-256.

## Próximos passos

1. Robson instala o APK 0.2.0 (Ajustes › Baixar app) e confere: ícone, login, dados importados, bancos em Ajustes › Notificações dos bancos, um gasto pequeno aparecendo em **A confirmar**.
2. Testar atualização no aparelho: publicar uma mudança pequena com `publicar-ota.sh`, abrir o app, ver a pergunta e a recarga.
3. Robson confere os dados importados mês a mês no site; ajustes viram tarefa nova.
4. Pendências abertas: [menores das fases 3–7](../pendencias/2026-12-15-1710-melhorias-menores-fases-3-7.md), [segurança da Fase 2](../pendencias/2026-12-15-1230-melhorias-seguranca-fase-2.md), [menores da Fase 1](../pendencias/2026-12-15-1500-melhorias-menores-fase-1.md).

## Pendências criadas

Nenhuma. Fechada: [OTA](../pendencias/2026-12-15-1700-ota-expo-updates.md).
