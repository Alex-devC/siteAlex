/**
 * Script idempotente para cadastro inicial de Identidade Sonora dos 4 projetos existentes.
 *
 * REGRAS DE SEGURANÇA:
 * - NÃO cria projetos novos; exige que ENDYX, ORVIXI, GRITO 220 e LUNINHO KIDS já existam.
 * - NÃO executa migration automaticamente; exige que a migration 20261229200000_add_sound_identity
 *   já tenha sido aplicada com autorização prévia.
 * - NÃO altera catálogo musical, gravações, lançamentos, publicações externas ou temas.
 * - Utiliza upsert por `slug` (gêneros) e `projectId` (identidade sonora), evitando duplicações.
 *
 * Execução (após aplicar a migration):
 *   npx tsx backend/scripts/seed-sound-identity.ts
 */
import dotenv from 'dotenv';
import path from 'node:path';
import {PrismaClient} from '@prisma/client';
import {INITIAL_SOUND_IDENTITIES} from '../src/soundIdentity/initialData.js';
import {normalizeGenreName, slugifyGenreName} from '../src/soundIdentity/soundIdentity.types.js';

dotenv.config({path: path.resolve(process.cwd(), 'backend/.env')});

async function main() {
  const prisma = new PrismaClient();
  try {
    // 1. Upsert de todos os gêneros únicos por slug
    const allGenreNames = new Set<string>();
    for (const item of INITIAL_SOUND_IDENTITIES) {
      for (const name of [...item.primaryGenres, ...item.secondaryGenres]) {
        allGenreNames.add(normalizeGenreName(name));
      }
    }

    const genreIdBySlug = new Map<string, string>();
    for (const name of [...allGenreNames].sort((a, b) => a.localeCompare(b, 'en'))) {
      const slug = slugifyGenreName(name);
      const genre = await prisma.soundGenre.upsert({
        where: {slug},
        create: {name, slug, description: null},
        update: {name},
      });
      genreIdBySlug.set(slug, genre.id);
    }

    console.log(`[SoundIdentity] ${genreIdBySlug.size} gêneros garantidos (upsert por slug).`);

    // 2. Upsert de SoundIdentity por projectId existente + sincronização de vínculos N:N
    for (const item of INITIAL_SOUND_IDENTITIES) {
      const project = await prisma.project.findUnique({
        where: {slug: item.projectSlug},
        select: {id: true, name: true, slug: true},
      });
      if (!project) {
        throw new Error(`Projeto existente não encontrado para slug "${item.projectSlug}".`);
      }

      await prisma.$transaction(async (tx) => {
        const identity = await tx.soundIdentity.upsert({
          where: {projectId: project.id},
          create: {
            projectId: project.id,
            sectionTitle: item.sectionTitle,
            essence: item.essence,
            influences: item.influences,
            productionCharacteristics: item.productionCharacteristics,
            vocals: item.vocals,
            instrumentation: item.instrumentation,
            atmosphere: item.atmosphere,
            experience: item.experience,
            highlights: item.highlights,
            isPublished: item.isPublished,
          },
          update: {
            sectionTitle: item.sectionTitle,
            essence: item.essence,
            influences: item.influences,
            productionCharacteristics: item.productionCharacteristics,
            vocals: item.vocals,
            instrumentation: item.instrumentation,
            atmosphere: item.atmosphere,
            experience: item.experience,
            highlights: item.highlights,
            isPublished: item.isPublished,
          },
        });

        await tx.soundIdentityGenre.deleteMany({
          where: {soundIdentityId: identity.id},
        });

        const links = [
          ...item.primaryGenres.map((name, sortOrder) => ({
            soundIdentityId: identity.id,
            genreId: genreIdBySlug.get(slugifyGenreName(name))!,
            genreType: 'PRIMARY' as const,
            sortOrder,
          })),
          ...item.secondaryGenres.map((name, sortOrder) => ({
            soundIdentityId: identity.id,
            genreId: genreIdBySlug.get(slugifyGenreName(name))!,
            genreType: 'SECONDARY' as const,
            sortOrder,
          })),
        ];

        await tx.soundIdentityGenre.createMany({data: links});
      });

      console.log(
        `[SoundIdentity] ${project.name} (${project.slug}): upsert concluído (${item.primaryGenres.length} principais, ${item.secondaryGenres.length} secundários).`
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[SoundIdentity] Falha no cadastro inicial:', err instanceof Error ? err.message : err);
  process.exit(1);
});
