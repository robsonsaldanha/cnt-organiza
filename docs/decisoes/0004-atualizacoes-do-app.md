# 0004 — Atualizações do app Android pelo próprio servidor

**Data:** 2026-12-15 · **Status:** aceita · **Quem decidiu:** Robson (comportamento) e Claude (técnica)

## Contexto

O Robson não quer baixar APK a cada mudança. Pediu: o app confere ao abrir e pergunta se quer atualizar; "Agora não" segue funcionando sem erro de versão; atualização que quebraria o app é obrigatória e acontece sozinha.

## Decisão

Dois caminhos, ambos servidos pela nossa API (nada de serviço externo):

1. **Código do app** (telas, regras, leitores de banco) via `expo-updates`, protocolo v1, com o servidor em `/api/app/atualizacoes`. Manifestos **assinados** (RSA; certificado no app, chave privada só na VPS). Cada publicação é marcada opcional ou obrigatória (`scripts/publicar-ota.sh [--obrigatoria]`).
   - `runtimeVersion` = versão do `app.json`: o servidor só entrega código feito para o APK instalado. Por isso "Agora não" nunca quebra: o app fica na versão que já roda.
   - Obrigatória pulada não se perde: se qualquer publicação depois da que o app roda for obrigatória, a última vem como obrigatória.
2. **APK novo** só quando muda a parte nativa (novo módulo, permissão): sobe-se a `version` do `app.json` e publica-se o APK (`scripts/publicar-apk.sh <id> [--obrigatoria]`). O app compara o build instalado com o `build`/`minimoBuild` de `/api/app/android/versao` e oferece ou exige o APK.

## Alternativas

- **EAS Update (Expo):** serviço pago/externo e dados fora da nossa VPS.
- **Só APK:** cada correção exigiria baixar e instalar à mão.

## Consequências

- Atualização de código: segundos, sem sair do app. APK novo: desde a 0.4.0 o app baixa o APK sozinho (com progresso) e abre o instalador do Android (permissão `REQUEST_INSTALL_PACKAGES`); o Android sempre pede o toque em "Instalar" e, na primeira vez, que se permita instalar apps vindos do CNT Organiza (não dá para instalar em silêncio fora da Play Store). Falhou o download? Cai no caminho antigo, pelo navegador.
- Perder a chave de assinatura das atualizações = APK novo com outro certificado. Cópia em `_privado/ota-chaves/`.
