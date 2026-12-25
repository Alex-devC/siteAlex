# Arquitetura Técnica — ALEX FABIANO LONGO Music Collective

## 1. Visão Geral

O sistema é organizado como um monorepo com **separação estrita entre frontend e backend**, sem uso de Docker e sem dependência obrigatória de serviços em nuvem externos (Google Cloud, Firebase ou afins).

- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS v4.
- **Backend (`backend/`)**: Node.js + TypeScript + Express + Prisma ORM.
- **Armazenamento (`storage/`)**: disco local do servidor, fora da raiz pública do frontend, acessado por meio da abstração `StorageProvider`.
- **Banco principal**: PostgreSQL (`backend/prisma/schema.prisma`).
- **Banco alternativo**: MySQL (`backend/prisma/schema.mysql.prisma`), mantendo o mesmo modelo conceitual.
- **Design aprovado**: os 5 HTMLs originais em `design/` são preservados integralmente como referência visual oficial.

## 2. Rotas e Segurança de Acesso

### Área Pública
- `/` — Portal do Music Collective.
- `/:slug` — Template compartilhado e dinâmico para `endyx`, `orvixi`, `grito-220`, `luninho-kids` (e novos projetos futuros).

### Área Administrativa (`/config`)
- **Sem botão, link ou atalho visível** no portal público ou nas páginas de projeto.
- Acesso exclusivamente por URL direta: `/config` e `/config/login`.
- Usuários não autenticados em `/config` são redirecionados para `/config/login`.
- Endpoints administrativos na API permanecem sob `/api/v1/admin/*`.

### DJ Network (`/dj-network`)
- Preserva o ponto de entrada discreto já aprovado nos designs do Stitch (sem formulário de login público embutido nas páginas de projeto).
- Rotas: `/dj-network` e `/dj-network/login`.
- Fluxo de credenciamento aprovado:
  1. Visitante envia solicitação (`PENDING`).
  2. Administrador analisa e aprova ou rejeita em `/config`.
  3. Ao aprovar, é gerado um **convite seguro com token único e expiração limitada** (`DjInvitationToken`) para que o DJ defina sua própria senha.
  4. Somente após autenticação o DJ acessa downloads exclusivos autorizados.
  5. Nenhuma conta DJ é criada automaticamente sem aprovação administrativa.

## 3. Autenticação e Sessão

- Sessões próprias persistidas em banco (`UserSession`), armazenando apenas `tokenHash`.
- Cookies `HttpOnly`, `SameSite` configurável (`lax`/`strict`/`none`) e `Secure` em produção.
- Nenhum segredo ou credencial é fixado no código-fonte.

## 4. Tratamento de Arquivos Alterados Antes da Etapa 1

Inspeção realizada antes da reestruturação:
- `metadata.json`: preservado na raiz (metadados do projeto).
- `index.html`: migrado integralmente para `frontend/index.html` (fontes `Syne`, `DM Sans`, `Space Mono` e metadados OG preservados).
- `src/index.css`: migrado integralmente para `frontend/src/styles/index.css` (todos os tokens Tailwind v4 dos 5 designs preservados).
- `src/data/projects.ts`: copiado para `docs/stitch-data-reference.ts` apenas como referência histórica de textos/URLs do Stitch; **não é importado pelo frontend ativo**, respeitando a regra de não fixar dados dos projetos em componentes.

## 5. Escopo da Etapa 1 (Concluído)

- Monorepo estruturado (`frontend/`, `backend/`, `storage/`, `design/`, `docs/`).
- TypeScript estrito independente nos dois projetos.
- Prisma configurado para PostgreSQL + schema espelho compatível para MySQL.
- Validação de ambiente com Zod (`backend/src/config/env.ts`).
- Express configurado com `helmet`, `cors`, `cookie-parser`, `express-rate-limit` e error handler sanitizado.
- Endpoint `GET /api/v1/health` ativo retornando HTTP `200`.
- Camada `StorageProvider` + `LocalStorageProvider` preparada para as próximas etapas.
