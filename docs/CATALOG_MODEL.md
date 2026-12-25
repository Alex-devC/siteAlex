# Modelagem do Catálogo Musical — Etapa 2.1

**Projeto:** ALEX FABIANO LONGO — Music Collective  
**Compatibilidade:** PostgreSQL (principal) e MySQL 8.0+ (espelho) via Prisma ORM.

## 1. Separação Conceitual

O catálogo separa explicitamente cinco conceitos distintos:

1. **Composição Musical (`MusicalWork`)** — a obra intelectual (título, `iswc` opcional e único, créditos de composição via `MusicalWorkContributor`).
2. **Música e Versões Derivadas (`Track`)** — agrupamento editorial pertencente a um `Project` dinâmico, com tipo obrigatório:
   - `PRIMARY`: música de origem (`parentTrackId = NULL`).
   - `DERIVED`: versão derivada obrigatoriamente vinculada diretamente a uma música `PRIMARY` (`parentTrackId` NOT NULL).
   - Tipos de versão armazenados na tabela extensível `VersionType` (não é enum fechado).
3. **Gravação / Fonograma (`Recording`)** — o registro fonográfico de uma `Track` (e opcionalmente de uma `MusicalWork`). Possui `isrc` **opcional e único** (ISO 3901, 12 caracteres normalizados). **Nunca** é gerado automaticamente nem herdado da música principal.
4. **Lançamento (`Release` + `ReleaseRecording`)** — produto comercial ou editorial (Single, EP, Album, Remix Pack, etc.) que agrupa uma ou mais gravações via tabela associativa `ReleaseRecording` (`discNumber`, `trackNumber`).
5. **Distribuição e Plataformas Externas (`ExternalPlatform` + `ExternalPublication`)** — links e registros de publicação vinculados especificamente à `Track` (música principal **ou** versão derivada), com plataforma extensível, `distributorName` opcional (ex.: Somvibe), `publicationType`, `externalUrl`, `externalId`, `publishedAt` e `status`.

Entidades de apoio:
- **`Artist`** — cadastro dinâmico de artistas e colaboradores.
- **`TrackContributor`** e **`MusicalWorkContributor`** — participações, featurings, remixers, produtores e compositores.

## 2. Diagrama de Relacionamentos

```text
Project (1) ────< (N) Track [PRIMARY | DERIVED]
Project (1) ────< (N) Release

MusicalWork (1) ────< (N) Track          (opcional, SetNull)
MusicalWork (1) ────< (N) Recording      (opcional, SetNull)
MusicalWork (1) ────< (N) MusicalWorkContributor >──── (1) Artist

VersionType (1) ────< (N) Track          (opcional, SetNull — tabela extensível)

Track [PRIMARY] (1) ────< (N) Track [DERIVED]   (self-ref "TrackHierarchy", ON DELETE RESTRICT)
Track (1) ────< (N) TrackContributor >──── (1) Artist
Track (1) ────< (N) Recording                   (ON DELETE RESTRICT)
Track (1) ────< (N) ExternalPublication         (ON DELETE CASCADE)

Recording (1) ────< (N) ReleaseRecording >──── (1) Release  (ON DELETE RESTRICT na gravação)
Recording (1) ────< (N) ExternalPublication     (opcional, SetNull)
Release   (1) ────< (N) ExternalPublication     (opcional, SetNull)

ExternalPlatform (1) ────< (N) ExternalPublication (ON DELETE RESTRICT)
```

## 3. Regras de Negócio e Integridade

### Hierarquia Música Principal vs. Versão Derivada
- `trackType = 'PRIMARY'` exige `parentTrackId = null`.
- `trackType = 'DERIVED'` exige `parentTrackId` apontando diretamente para uma `Track` com `trackType = 'PRIMARY'`.
- Auto-referência (`parentTrackId === id`) é proibida.
- Vincular versão derivada a outra versão derivada é proibido.
- Versão derivada deve pertencer ao mesmo `projectId` da música principal.
- Converter `PRIMARY` com versões vinculadas em `DERIVED` é bloqueado (`409 PRIMARY_HAS_VERSIONS`).
- Excluir `PRIMARY` com versões vinculadas é bloqueado (`409 PRIMARY_HAS_VERSIONS`, `ON DELETE RESTRICT`) — versões nunca são apagadas automaticamente.
- Consulta de música principal (`GET /api/v1/catalog/tracks/:id`) recupera todas as suas versões em uma única query Prisma (`include: { versions: ... }`).

### Gravações e ISRC
- `Recording.isrc` é normalizado (sem espaços/hífens, maiúsculas) e validado contra `^[A-Z]{2}[A-Z0-9]{3}\d{7}$` (ISO 3901).
- `isrc` é **nullable** e possui índice `@unique` (PostgreSQL e MySQL permitem múltiplos `NULL`, garantindo unicidade apenas quando informado).
- Versões internas ou exclusivas de DJs podem existir sem gravação ou com gravação sem ISRC.
- Não existe herança automática de ISRC nem geração automática.

### Permissões Independentes (Backend-Enforced)
Cada `Track` (principal ou derivada) possui de forma independente:
- `accessLevel`: `PUBLIC` | `DJ_ONLY` | `RESTRICTED` (padrão seguro: `RESTRICTED`).
- `allowLocalPlayback`: `Boolean` (padrão: `false`).
- `allowDownload`: `Boolean` (padrão: `false`).

Os endpoints públicos (`/api/v1/catalog/public/*` e `/api/v1/projects/:slug`):
- Exibem **apenas** `status = 'PUBLISHED'` e `accessLevel = 'PUBLIC'`.
- Omitem `previewAudioAssetId` / `previewAudioUrl` quando `allowLocalPlayback = false`.
- Omitem `publicDownloadAssetId` / `publicDownloadUrl` quando `allowDownload = false`.
- Exibem **apenas** publicações externas com `status = 'PUBLISHED'`.

## 4. Migrações

- **PostgreSQL:** `backend/prisma/migrations/20261225000000_init_catalog/migration.sql` (inclui `CHECK` constraints e trigger PL/pgSQL `validate_track_hierarchy`).
- **MySQL 8.0+:** `backend/prisma/migrations-mysql/20261225000000_init_catalog/migration.sql` (inclui `CHECK` constraints compatíveis com MySQL 8.0.16+). Triggers opcionais em `triggers.optional.sql` (evita diretiva `DELIMITER` incompatível com executores SQL padrão).

Aplicação após configurar `DATABASE_URL`:
```bash
# PostgreSQL
npx prisma migrate deploy --schema=backend/prisma/schema.prisma

# MySQL (espelho)
npx prisma migrate deploy --schema=backend/prisma/schema.mysql.prisma
```

## 5. Endpoints REST (`/api/v1/catalog/*`)

### Públicos (sempre ativos)
- `GET /api/v1/catalog/public/tracks` — lista músicas principais `PUBLISHED + PUBLIC` com versões públicas.
- `GET /api/v1/catalog/public/tracks/:id` — detalhe público de música/versão respeitando permissões.

### Gestão (bloqueados com `403` em `NODE_ENV=production` até etapa de autenticação/RBAC)
- `GET /api/v1/catalog/projects`
- `GET | POST /api/v1/catalog/version-types`, `PATCH | DELETE /api/v1/catalog/version-types/:id`
- `GET | POST /api/v1/catalog/platforms`, `PATCH | DELETE /api/v1/catalog/platforms/:id`
- `GET | POST /api/v1/catalog/artists`, `PATCH | DELETE /api/v1/catalog/artists/:id`
- `GET | POST /api/v1/catalog/works`, `GET | PATCH | DELETE /api/v1/catalog/works/:id`
- `POST /api/v1/catalog/works/:id/contributors`, `DELETE /api/v1/catalog/works/:id/contributors/:contributorId`
- `GET /api/v1/catalog/tracks/primaries?search=&projectId=` — busca músicas principais pelo título
- `GET | POST /api/v1/catalog/tracks`, `GET | PATCH | DELETE /api/v1/catalog/tracks/:id`
- `POST /api/v1/catalog/tracks/:id/contributors`, `DELETE /api/v1/catalog/tracks/:id/contributors/:contributorId`
- `GET | POST /api/v1/catalog/tracks/:id/publications`
- `GET | POST /api/v1/catalog/recordings`, `GET | PATCH | DELETE /api/v1/catalog/recordings/:id`
- `GET | POST /api/v1/catalog/releases`, `GET | PATCH | DELETE /api/v1/catalog/releases/:id`
- `POST /api/v1/catalog/releases/:id/recordings`, `DELETE /api/v1/catalog/releases/:id/recordings/:recordingId`
- `GET | POST /api/v1/catalog/publications`, `PATCH | DELETE /api/v1/catalog/publications/:id`
