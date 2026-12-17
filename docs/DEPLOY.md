# Deploy

Endereço público: **https://organiza.cntoficial.com.br** (DNS no Cloudflare, com proxy, apontando para a VPS). O nginx serve o site (build web do Expo) e repassa `/api/` para a API em `127.0.0.1:4100`.

## VPS

- Acesso: `ssh cnt-vps` (host e porta na config SSH local; nunca no repo).
- Projeto: `/var/www/cnt-organiza` (clone deste repo, usuário `robson`).
- Segredos: `apps/api/.env` na VPS, permissão `600`, nunca no repo. Modelo em [`apps/api/.env.example`](../apps/api/.env.example). As chaves (`CHAVE_MESTRA`, `CHAVE_HMAC`, `JWT_SEGREDO`, `BACKUP_PASS`) foram geradas na própria VPS com `openssl rand -base64 32` e **nunca saíram dela**.
- **Perder `CHAVE_MESTRA` = perder todos os dados cifrados.** Guarde uma cópia offline (cofre de senhas do Robson). Ver [SEGURANCA.md](SEGURANCA.md).
- Banco: `cnt_organiza` (produção) e `cnt_organiza_teste` (testes), cada um com usuário próprio `@'localhost'`. Ver [BANCO.md](BANCO.md). Nenhuma configuração do MySQL foi ou será alterada.

## Componentes

| Componente | Como roda                                                                                                                                     | Estado                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| API        | pm2 `cnt-organiza-api`, modo `fork`, `127.0.0.1:4100` ([`ecosystem.config.cjs`](../apps/api/ecosystem.config.cjs))                            | no ar                                                                  |
| Backup     | cron 03:30, [`scripts/backup-banco.sh`](../scripts/backup-banco.sh), cifrado, 30 dias em `~/backups/organiza/`                                | no ar                                                                  |
| nginx      | vhost próprio, cópia em [`infra/nginx/`](../infra/nginx/organiza.cntoficial.com.br.conf)                                                      | no ar                                                                  |
| Web        | build estático do Expo em `/var/www/cnt-organiza-web/site`, publicado por [`scripts/publicar-web.sh`](../scripts/publicar-web.sh)             | no ar                                                                  |
| APK        | GitHub Actions ([`android.yml`](../.github/workflows/android.yml)); arquivo em `/var/www/cnt-organiza-web/apk`, baixado só por quem tem login | no ar                                                                  |
| OTA        | atualização do app pelo próprio app                                                                                                           | pendente ([pendência](pendencias/2026-12-15-1700-ota-expo-updates.md)) |

**pm2 em modo `fork`, nunca `cluster`:** o modo cluster não carrega o `--env-file` com ESM (a API caiu em loop no primeiro deploy) e multiplicaria o limite de tentativas, que fica em memória.

A API confia em `X-Forwarded-For` só quando a conexão vem de `127.0.0.1` (o nginx). Ao configurar o nginx, use `$remote_addr`, nunca `$proxy_add_x_forwarded_for`.

## nginx (servidor compartilhado)

O nginx da VPS atende vários sites. Regras:

- Só mexemos no **nosso** arquivo: `/etc/nginx/sites-available/organiza.cntoficial.com.br` (link em `sites-enabled`). Nada de editar outros sites nem o `nginx.conf`.
- Sempre `sudo nginx -t` antes de `sudo systemctl reload nginx`.
- A porta 443 é de um roteador SNI (`stream`) que repassa para `127.0.0.1:8443` com PROXY protocol; por isso o vhost usa `listen 127.0.0.1:8443 ssl proxy_protocol` e o snippet `cloudflare-real-ip.conf` (IP real do visitante, recusa quem não vem do Cloudflare).
- Certificado Let's Encrypt por webroot (`/var/www/cnt-organiza-web/acme`); a renovação automática do certbot já cobre.
- Cabeçalhos de segurança no nível do `server` (CSP rígida `script-src 'self'`, HSTS, `X-Frame-Options DENY`). Não use `add_header` dentro de `location`: isso apaga os do `server`.

## Web

```bash
bash scripts/publicar-web.sh     # do seu computador, na main
```

Gera o build (`expo export --platform web`), ajusta o HTML (idioma, cor do tema) e envia por `ssh` para `site/`. A versão anterior fica em `anterior/` para voltar rápido.

## APK Android

- Compilado no GitHub Actions em todo PR/push que mexe em `apps/mobile`, `packages/ui` ou `packages/shared`: `expo prebuild` → `gradlew assembleRelease`. **Assinado** (`zipalign` + `apksigner`) só em push na `main` ou disparo manual, num segundo job que não roda código do projeto. Em PR o APK sai sem assinatura (só confere que compila).
- Assinado com a chave do projeto (PKCS12). A chave e a senha ficam **só** nos segredos do GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_SENHA`) e numa cópia em `_privado/android/` do computador do Robson. **Perder a chave = o Android não aceita atualizar o app instalado** (teria de desinstalar).
- `versionCode` = número da execução do workflow.
- Publicar o APK de uma execução: `bash scripts/publicar-apk.sh <id-da-execucao>` (baixa o artefato com `gh` e envia para a VPS com `versao.json`).
- Download: tela **Ajustes › Baixar app** no site. A API (`/api/app/android`) entrega um link assinado de 5 minutos; sem login não baixa.
- APK **obrigatório**: `bash scripts/publicar-apk.sh <id> --obrigatoria` (grava `minimoBuild`; o app abaixo dele bloqueia até instalar). Use quando a parte nativa mudou e o APK velho deixaria de funcionar com a API.

## Atualizações do app (sem APK)

Ver [ADR 0004](decisoes/0004-atualizacoes-do-app.md).

- Mudou só código do app (`apps/mobile/src`, `packages/ui`, `packages/shared`)? Depois do merge na `main`: `bash scripts/publicar-ota.sh` (opcional: o app pergunta ao abrir) ou `bash scripts/publicar-ota.sh --obrigatoria --mensagem "texto"` (o app atualiza sozinho). Use obrigatória quando a versão anterior do app quebraria com a API nova.
- Conferir no celular: o rodapé de **Ajustes** mostra "original do APK" ou a data da atualização em uso.
- Mudou parte nativa (dependência nativa nova, permissão, `app.json` de Android)? Suba `expo.version` no `app.json` **e** publique APK novo. Atualizações de código passam a valer só para o APK novo.
- Arquivos na VPS: `/var/www/cnt-organiza-web/ota/<versão>/<id>/` (saída do `expo export` + `info.json`). Desfazer uma atualização: publique de novo o código anterior (`git switch --detach <commit>` e `publicar-ota.sh --obrigatoria`). Apagar a pasta não basta: quem já baixou fica nela.
- Assinatura: certificado público em `apps/mobile/certs/certificate.pem`; chave privada **só** na VPS em `~/.config/cnt-organiza/ota-chave.pem` (`OTA_CHAVE_PRIVADA` no `.env` da API) e cópia em `_privado/ota-chaves/`.

## Procedimento

Use a skill `organiza-deploy`. Resumo:

```bash
ssh cnt-vps
cd /var/www/cnt-organiza
git pull --ff-only
npm ci && npm run build -w apps/api
bash scripts/backup-banco.sh          # se houver migração nova
npm run db:migrate -w apps/api
pm2 restart cnt-organiza-api
curl -fsS http://127.0.0.1:4100/api/saude   # {"ok":true}
```

## Backup e restauração

- Arquivo: `~/backups/organiza/AAAAMMDD-HHMM-cnt_organiza.sql.gz.enc` (gzip + AES-256 com `BACKUP_PASS`).
- Log do cron: `~/backups/organiza/backup.log`.
- Restaurar (operação destrutiva, só com o Robson ciente): `openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASS -in ARQ | gunzip | mysql ...`. Teste de restauração feito em 2026-12-15 num banco temporário, apagado em seguida.

## Primeiro acesso do dev

O dev ativa a conta com um código de uso único (24h), gerado na VPS:

```bash
cd /var/www/cnt-organiza && npm run dev:gerar-ativacao -w apps/api
```

O código vai para o Robson **só pelo chat**, nunca em arquivo. Ver [modulos/painel-dev.md](modulos/painel-dev.md).

## Migração da cifra (v1 → v2)

Feita uma vez (2026-12-16). Se um dia precisar repetir (ex.: restaurar um backup antigo): backup, `npm run build -w apps/api`, `npm run db:migrar-cifra -w apps/api` (só confere), `pm2 stop cnt-organiza-api`, `npm run db:migrar-cifra -w apps/api -- --aplicar`, `pm2 start cnt-organiza-api`. A API nova não lê dados v1.

## Histórico

| Data       | Versão                          | Observação                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-15 | Fase 2                          | Primeiro deploy: banco, API no pm2 (`127.0.0.1:4100`), backup diário cifrado com restauração testada.                                                                                                                                                                                                                                                                                            |
| 2026-12-15 | Fases 3–7                       | Domínio com HTTPS, site web, finanças, notificações, painel de suporte e APK.                                                                                                                                                                                                                                                                                                                    |
| 2026-12-16 | Segurança (#16)                 | Migração 0002 (enum da auditoria) com backup antes; nginx: rota do APK fora do log de acesso; APK 0.3.0.                                                                                                                                                                                                                                                                                         |
| 2026-12-16 | Cifra v2 (#18)                  | Backup, conferência (nada gravado), API parada ~5 s, 2059 valores regravados em v2 numa transação; segunda conferência: todos em v2.                                                                                                                                                                                                                                                             |
| 2026-12-16 | Compromissos (#21)              | Backup, migração 0003 (tabelas novas e colunas em `conta_pagar`, só CREATE/ADD), API reiniciada, site publicado, atualização automática para o app 0.3.0 (opcional).                                                                                                                                                                                                                             |
| 2026-12-16 | Banco zerado (pedido do Robson) | Backup cifrado antes (`20261216-1350`). Apagados os dados de finanças (lançamentos, contas, categorias, compromissos, vencimentos, sugestões), avisos e auditoria; mantidos logins, família, membros, visibilidade e sessões. Script de uso único (não versionado), removido da VPS depois; 1 registro de auditoria documenta o zeramento. Categorias padrão voltam sozinhas no primeiro acesso. |
| 2026-12-16 | APK 0.4.0 (#24)                 | APK 0.4.0 (build 20) publicado, opcional: baixa e instala o APK novo por dentro do app.                                                                                                                                                                                                                                                                                                          |
| 2026-12-16 | #26 a #29 e APK 0.5.0           | Web e OTA 0.4.0 com valor em centavos e datas com calendário (#26). APK 0.5.0 (build 26) com abas por módulo, base de Tarefas e Fitness e previstos em Lançamentos (#27, #28). Cartão dentro da conta (#29): backup `20261216-1652`, migração `0004_cartao_na_conta`, API reiniciada, web e OTA 0.5.0 publicados.                                                                                |
