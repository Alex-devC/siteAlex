# Guia de Banco de Dados — Prisma (PostgreSQL & MySQL)

## Estratégia Adotada (Opção A)

- **Banco principal:** PostgreSQL (`backend/prisma/schema.prisma`).
- **Banco alternativo (espelho):** MySQL (`backend/prisma/schema.mysql.prisma`).
- Não utilize PostgreSQL e MySQL simultaneamente na mesma instância.
- O modelo conceitual foi desenhado sem recursos exclusivos de um único SGBD:
  - Sem arrays nativos do PostgreSQL (`String[]`).
  - Textos longos anotados explicitamente com `@db.Text` (evita truncamento em `VARCHAR(191)` no MySQL).
  - Relacionamentos explícitos para pilares sonoros, links de streaming e ativos visuais.
  - Chaves primárias com `@default(cuid())` (compatível com ambos).

## Comandos Úteis

### PostgreSQL (Principal)
```bash
# Validar schema
npx prisma validate --schema=backend/prisma/schema.prisma

# Gerar Prisma Client
npx prisma generate --schema=backend/prisma/schema.prisma

# Criar migração (Etapa 2 em diante, após configurar DATABASE_URL)
npx prisma migrate dev --name init --schema=backend/prisma/schema.prisma
```

### MySQL (Alternativo)
Caso opte por implantar em servidor MySQL:
1. Defina `DATABASE_URL="mysql://usuario:senha@host:3306/sitealex"` no `.env`.
2. Valide e gere o client com o schema espelho:
```bash
npx prisma validate --schema=backend/prisma/schema.mysql.prisma
npx prisma generate --schema=backend/prisma/schema.mysql.prisma
```

## Principais Entidades

- `CollectiveSettings` — textos e mídia do portal principal.
- `Project`, `ProjectTheme`, `ProjectSonicPillar`, `ProjectAsset`, `ProjectStreamingLink` — páginas dinâmicas de projetos com temas independentes.
- **Catálogo musical (Etapa 2.1 — veja [`docs/CATALOG_MODEL.md`](./CATALOG_MODEL.md)):**
  - `MusicalWork`, `Artist`, `MusicalWorkContributor`, `TrackContributor` — composições (ISWC opcional) e colaborações.
  - `VersionType` — tipos de versão extensíveis (não é enum fechado).
  - `Track` — música principal (`PRIMARY`) e versões derivadas (`DERIVED`, `parentTrackId` obrigatório com `ON DELETE RESTRICT`), com permissões independentes (`accessLevel`, `allowLocalPlayback`, `allowDownload`).
  - `Recording` — gravações/fonogramas com `isrc` opcional e único (sem geração nem herança automática).
  - `Release`, `ReleaseRecording` — lançamentos vinculados N:N a gravações.
  - `ExternalPlatform`, `ExternalPublication` — plataformas extensíveis e links de distribuição por música/versão.
- `MediaAsset` — biblioteca de mídia preservando `originalName` e `storedFileName` separadamente.
- `DjExclusiveAsset` — catálogo exclusivo da DJ Network vinculado à biblioteca de mídia.
- `User`, `UserSession`, `DjAccessRequest`, `DjInvitationToken`, `AuditLog` — autenticação própria por sessão HttpOnly, fluxo de convite com expiração e trilha de auditoria.

## Migrações Baseline

- PostgreSQL: `backend/prisma/migrations/20261225000000_init_catalog/migration.sql` (inclui `CHECK` constraints e trigger `validate_track_hierarchy`).
- MySQL 8.0+: `backend/prisma/migrations-mysql/20261225000000_init_catalog/migration.sql` (triggers opcionais em `triggers.optional.sql`).
