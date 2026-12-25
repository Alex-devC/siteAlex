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
- `Release`, `Track` — lançamentos, múltiplas versões de gravação e políticas de download (`NONE`, `PUBLIC`, `DJ_NETWORK`).
- `MediaAsset` — biblioteca de mídia preservando `originalName` e `storedFileName` separadamente.
- `DjExclusiveAsset` — catálogo exclusivo da DJ Network vinculado à biblioteca de mídia.
- `User`, `UserSession`, `DjAccessRequest`, `DjInvitationToken`, `AuditLog` — autenticação própria por sessão HttpOnly, fluxo de convite com expiração e trilha de auditoria.
