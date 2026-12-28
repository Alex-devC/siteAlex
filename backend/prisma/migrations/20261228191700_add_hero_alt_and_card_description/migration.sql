-- Migration incremental não destrutiva:
-- Persiste heroImageAlt em CollectiveSettings e cardDescription em Project
-- eliminando as últimas leituras de conteúdo editorial em seedData.ts.

-- AlterTable
ALTER TABLE "CollectiveSettings" ADD COLUMN "heroImageAlt" TEXT;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN "cardDescription" TEXT;

-- Backfill seguro dos valores canônicos atuais (não sobrescreve valores já definidos)
UPDATE "CollectiveSettings"
SET "heroImageAlt" = 'Composição gráfica contemporânea de cultura musical, vinil e colagem editorial'
WHERE "id" = 'default'
  AND "heroImageAlt" IS NULL;

UPDATE "Project"
SET "cardDescription" = 'Espaço reservado para descrição do projeto.'
WHERE "slug" IN ('endyx', 'orvixi', 'luninho-kids', 'grito-220')
  AND "cardDescription" IS NULL;
