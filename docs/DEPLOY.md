# Deploy

Esqueleto; preenchido nas Fases 2 (API/banco) e 7 (produção, domínio, OTA).

## VPS

- Acesso: `ssh cnt-vps`.
- Caminho do projeto: a definir na Fase 2 (proposta: `/var/www/cnt-organiza`).
- Segredos: `.env` na VPS, permissão `600`, nunca no repo. Modelo em `.env.example`.

## Componentes

| Componente | Como roda |
|---|---|
| API | systemd (ou pm2), atrás do nginx em `/api` |
| Web | build estático do Expo servido pelo nginx |
| OTA | servidor de updates para `expo-updates` |
| APK | gerado com EAS Build; link na área logada do site; keystore fora do repo |

## Procedimento

Use a skill `organiza-deploy`.

## Histórico

| Data | Versão | Observação |
|---|---|---|
| — | — | Nenhum deploy ainda |
