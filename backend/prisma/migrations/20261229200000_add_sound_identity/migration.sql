-- Migration incremental e NÃO destrutiva:
-- Adiciona Identidade Sonora (SoundIdentity), gêneros reutilizáveis (SoundGenre)
-- e relacionamento N:N (SoundIdentityGenre) com tipo PRIMARY / SECONDARY.
-- Não altera nem remove tabelas ou registros existentes.

-- CreateEnum
CREATE TYPE "SoundGenreType" AS ENUM ('PRIMARY', 'SECONDARY');

-- CreateTable
CREATE TABLE "SoundIdentity" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sectionTitle" TEXT NOT NULL,
    "essence" TEXT NOT NULL,
    "influences" TEXT,
    "productionCharacteristics" TEXT,
    "vocals" TEXT,
    "instrumentation" TEXT,
    "atmosphere" TEXT,
    "experience" TEXT,
    "highlights" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SoundIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SoundGenre" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SoundGenre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SoundIdentityGenre" (
    "id" TEXT NOT NULL,
    "soundIdentityId" TEXT NOT NULL,
    "genreId" TEXT NOT NULL,
    "genreType" "SoundGenreType" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SoundIdentityGenre_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SoundIdentity_projectId_key" ON "SoundIdentity"("projectId");

-- CreateIndex
CREATE INDEX "SoundIdentity_isPublished_idx" ON "SoundIdentity"("isPublished");

-- CreateIndex
CREATE UNIQUE INDEX "SoundGenre_slug_key" ON "SoundGenre"("slug");

-- CreateIndex
CREATE INDEX "SoundGenre_name_idx" ON "SoundGenre"("name");

-- CreateIndex
CREATE UNIQUE INDEX "SoundIdentityGenre_soundIdentityId_genreId_key" ON "SoundIdentityGenre"("soundIdentityId", "genreId");

-- CreateIndex
CREATE INDEX "SoundIdentityGenre_soundIdentityId_genreType_sortOrder_idx" ON "SoundIdentityGenre"("soundIdentityId", "genreType", "sortOrder");

-- CreateIndex
CREATE INDEX "SoundIdentityGenre_genreId_idx" ON "SoundIdentityGenre"("genreId");

-- AddForeignKey
ALTER TABLE "SoundIdentity" ADD CONSTRAINT "SoundIdentity_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoundIdentityGenre" ADD CONSTRAINT "SoundIdentityGenre_soundIdentityId_fkey" FOREIGN KEY ("soundIdentityId") REFERENCES "SoundIdentity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoundIdentityGenre" ADD CONSTRAINT "SoundIdentityGenre_genreId_fkey" FOREIGN KEY ("genreId") REFERENCES "SoundGenre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
