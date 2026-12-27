# CORS e Upload de Áudio das Gravações — Guia Técnico

## 1. Origens de CORS por ambiente

O backend (`backend/src/middlewares/security.ts`) aplica validação estrita de `Origin` sem wildcard (`*`) e sem reflexão arbitrária.

| Ambiente | Comportamento | Configuração recomendada |
| --- | --- | --- |
| **Desenvolvimento local** | Aceita origens listadas em `FRONTEND_ORIGIN` e `APP_PUBLIC_URL`, além de requisições *same-origin* exatas (`protocolo + host`). | `FRONTEND_ORIGIN=http://localhost:3000,http://127.0.0.1:3000` |
| **Preview integrado (AI Studio)** | O frontend consome `/api/v1` no mesmo domínio HTTPS do preview. Como navegadores enviam `Origin` em `POST`/`PATCH`/`DELETE` mesmo em *same-origin*, o backend (em `dev`/`test`) aceita o `Origin` quando coincide exatamente com `x-forwarded-proto` (ou `req.protocol`) + `x-forwarded-host` (ou `host`). | Não exige alterar manualmente a URL dinâmica do preview no código. |
| **Produção** | Aceita **exclusivamente** origens explicitamente listadas em `FRONTEND_ORIGIN` e `APP_PUBLIC_URL` (normalizadas sem barra final). Qualquer origem externa recebe `403 CORS_FORBIDDEN`. | `FRONTEND_ORIGIN=https://seu-dominio-oficial.com` e `APP_PUBLIC_URL=https://seu-dominio-oficial.com` |

### Métodos, cabeçalhos e credenciais
- **Credenciais**: `credentials: true` (preparado para sessão via cookies `HttpOnly` na etapa de autenticação administrativa).
- **Métodos permitidos**: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` (preflight responde `204`).
- **Cabeçalhos aceitos**: `Content-Type`, `Authorization`, `X-Requested-With`, `X-File-Name`, `X-Overwrite`.
- **Cabeçalhos expostos**: `Content-Disposition`, `Accept-Ranges`, `Content-Range`, `Content-Length`.

---

## 2. Upload, armazenamento e streaming de áudio das gravações

O arquivo de áudio pertence à **Gravação (fonograma)** (`Recording.audioAssetId`), nunca diretamente à composição ou ao lançamento. Os arquivos são gravados em disco via `LocalStorageProvider`, fora da raiz pública do frontend, preservando no banco apenas os metadados (`MediaAsset`).

### Destino e visibilidade por permissão da música/versão
| Condição da música/versão | Visibilidade | Pasta em `storage/` |
| --- | --- | --- |
| `accessLevel = PUBLIC` e `allowLocalPlayback = true` | `PUBLIC` | `storage/musicas/{projectSlug}/` |
| `accessLevel = DJ_ONLY` | `PRIVATE_DJ` | `storage/dj-network/promocionais/` |
| `accessLevel = RESTRICTED` ou `allowLocalPlayback = false` | `ADMIN_ONLY` | `storage/outros/` |

Arquivos não públicos (`PRIVATE_DJ` e `ADMIN_ONLY`) **nunca** são servidos em `/api/v1/media/public/*` nem em `/api/v1/catalog/public/tracks/:id/audio`. Mesmo arquivos salvos em `musicas/` são revalidados em runtime pela rota pública de mídia caso as permissões da música/versão mudem posteriormente.

### Formatos e limites
- **Extensões aceitas**: `.mp3`, `.wav`, `.flac`, `.m4a`, `.ogg`.
- **Validação de conteúdo real**: verificação de assinatura binária (*magic bytes*) dos primeiros bytes do stream (`ID3`/frame sync MPEG, `RIFF/WAVE`, `fLaC`, `ftyp`, `OggS`), rejeitando arquivos vazios ou renomeados.
- **Limite de tamanho**: configurável por `MAX_UPLOAD_SIZE_MB` no `.env` (padrão `250`). O limite é aplicado durante a leitura do stream, descartando o arquivo temporário e retornando `413 FILE_TOO_LARGE` assim que excedido.
- **Conflito de nome**: gravação atômica (`fsp.link()`) retorna `409 FILE_NAME_CONFLICT` quando já existe arquivo com o mesmo nome na pasta, exigindo confirmação explícita (`X-Overwrite: true`) para substituição.

### Endpoints utilizados
- `GET /api/v1/catalog/upload-limits` — retorna `maxUploadSizeMb` e `allowedAudioExtensions`.
- `POST /api/v1/catalog/recordings/:id/audio` — upload em stream binário com cabeçalhos `X-File-Name` (URI-encoded) e opcional `X-Overwrite: true`.
- `GET /api/v1/catalog/recordings/:id/audio/meta` — metadados seguros do arquivo vinculado à gravação.
- `GET /api/v1/catalog/recordings/:id/audio` — streaming controlado com suporte a `Range` (`206 Partial Content`).
- `DELETE /api/v1/catalog/recordings/:id/audio` — desvincula e remove o arquivo físico se não estiver referenciado por outra gravação.
- `GET /api/v1/catalog/public/tracks/:id/audio` — streaming público restrito a faixas `PUBLISHED`, `PUBLIC` e `allowLocalPlayback = true`.

Todas as rotas administrativas de catálogo/áudio permanecem bloqueadas em `NODE_ENV=production` (`403 ADMIN_AUTH_NOT_CONFIGURED`) até a ativação da autenticação administrativa com sessão e RBAC.
