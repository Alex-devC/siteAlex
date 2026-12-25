# ALEX FABIANO LONGO — Music Collective

Monorepo do portal público, páginas dinâmicas de projetos musicais (**ENDYX**, **ORVIXI**, **LUNINHO KIDS** e **GRITO 220**), **DJ Network** e área administrativa (`/config`) do coletivo **Alex Fabiano Longo — Music Collective**.

> **Status atual:** Etapa 1 concluída — Base do Monorepo & Backend API.

## Estrutura do Repositório

```text
siteAlex/
├── frontend/          # SPA independente (React + TypeScript + Vite + Tailwind CSS)
├── backend/           # API REST independente (Node.js + TypeScript + Express + Prisma)
├── storage/           # Armazenamento local em disco (fora da raiz pública do frontend)
├── design/            # Artefatos originais exportados do Google Stitch (preservados)
├── docs/              # Documentação técnica, banco de dados, storage e referência visual
├── .env.example       # Template de variáveis de ambiente (sem credenciais reais)
└── package.json       # Scripts orquestradores do monorepo
```

## Rotas Previstas na Arquitetura

- **Portal público:** `/`
- **Projetos dinâmicos (template compartilhado + tema próprio):** `/endyx`, `/orvixi`, `/grito-220`, `/luninho-kids`
- **DJ Network (ponto de entrada discreto preservado nos designs):** `/dj-network`, `/dj-network/login`
- **Painel administrativo (sem links/atalhos públicos):** `/config`, `/config/login`
- **API REST independente:** `/api/v1/*` (`GET /api/v1/health` ativo na Etapa 1)

## Pré-requisitos

- Node.js `>= 20`
- npm `>= 10`
- PostgreSQL (banco principal; MySQL possui schema espelho em `backend/prisma/schema.mysql.prisma`)
- Nenhum Docker ou serviço Google é obrigatório.

## Configuração Inicial

```bash
cp .env.example .env
# Preencha DATABASE_URL, SESSION_SECRET e demais variáveis no .env
```

## Comandos Principais

```bash
# Executar frontend (porta 3000)
npm run dev:frontend

# Executar backend API (porta 3333)
npm run dev:backend

# Build completo (frontend + backend)
npm run build

# Verificação de tipos TypeScript (frontend + backend)
npm run lint

# Validação dos schemas Prisma (PostgreSQL e MySQL)
npm run prisma:validate
npm run prisma:validate:mysql
npm run prisma:generate
```

## Documentação Complementar

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/DATABASE_GUIDE.md`](docs/DATABASE_GUIDE.md)
- [`docs/STORAGE_GUIDE.md`](docs/STORAGE_GUIDE.md)
