/**
 * Seed estrutural idempotente para Prisma (PostgreSQL / MySQL).
 * Executar após configurar DATABASE_URL e rodar `prisma migrate dev`:
 *   npm run prisma:seed
 *
 * Regras rigorosas:
 * - Não cria usuários administradores com senha fixa nem faixas fictícias.
 * - NÃO registra imagens como disponíveis se os arquivos não existirem fisicamente no STORAGE_ROOT.
 * - NÃO grava `external/stitch/...` nem `sizeBytes: 0`.
 * - Preserva todos os textos editoriais, temas e configurações dos quatro projetos.
 */
import {PrismaClient} from '@prisma/client';
import {getEnv} from '../src/config/env.js';
import {
  SEED_COLLECTIVE,
  SEED_EXTERNAL_PLATFORMS,
  SEED_PROJECTS,
  SEED_VERSION_TYPES,
} from '../src/db/seedData.js';
import {LocalStorageProvider} from '../src/storage/LocalStorageProvider.js';

const prisma = new PrismaClient();
const env = getEnv();
const storage = new LocalStorageProvider(env.storageRootAbsolute);

async function main(): Promise<void> {
  console.log(`[Seed] STORAGE_ROOT resolvido: ${storage.getRootAbsolute()}`);
  await storage.ensureStructure();

  let installedAssets = 0;
  let missingAssets = 0;

  console.log('[Seed] Populando configurações do coletivo...');

  for (const vt of SEED_VERSION_TYPES) {
    await prisma.versionType.upsert({
      where: {slug: vt.slug},
      update: {name: vt.name, description: vt.description, sortOrder: vt.sortOrder},
      create: {
        slug: vt.slug,
        name: vt.name,
        description: vt.description,
        sortOrder: vt.sortOrder,
        isActive: true,
      },
    });
  }

  for (const pl of SEED_EXTERNAL_PLATFORMS) {
    await prisma.externalPlatform.upsert({
      where: {slug: pl.slug},
      update: {name: pl.name, category: pl.category, sortOrder: pl.sortOrder},
      create: {
        slug: pl.slug,
        name: pl.name,
        category: pl.category,
        sortOrder: pl.sortOrder,
        isActive: true,
      },
    });
  }

  let heroImageId: string | null = null;
  const heroFile = await storage.getFileInfo(SEED_COLLECTIVE.heroImageRelativePath);
  if (heroFile && heroFile.sizeBytes > 0) {
    const heroMedia = await prisma.mediaAsset.upsert({
      where: {relativePath: heroFile.relativePath},
      update: {
        originalName: SEED_COLLECTIVE.heroImageOriginalName,
        storedFileName: heroFile.storedFileName,
        extension: heroFile.extension,
        mimeType: heroFile.mimeType,
        sizeBytes: heroFile.sizeBytes,
        visibility: 'PUBLIC',
        isProvisional: false,
      },
      create: {
        originalName: SEED_COLLECTIVE.heroImageOriginalName,
        storedFileName: heroFile.storedFileName,
        category: 'IMAGENS',
        relativePath: heroFile.relativePath,
        extension: heroFile.extension,
        mimeType: heroFile.mimeType,
        sizeBytes: heroFile.sizeBytes,
        visibility: 'PUBLIC',
        isProvisional: false,
      },
    });
    heroImageId = heroMedia.id;
    installedAssets++;
  } else {
    missingAssets++;
    console.warn(
      `[Seed][AUSENTE] Coletivo hero não encontrado no storage local: ${SEED_COLLECTIVE.heroImageRelativePath} (registro de mídia não criado).`
    );
  }

  const existingCollective = await prisma.collectiveSettings.findUnique({
    where: {id: SEED_COLLECTIVE.id},
    select: {heroImageAlt: true},
  });

  await prisma.collectiveSettings.upsert({
    where: {id: SEED_COLLECTIVE.id},
    update: {
      brandName: SEED_COLLECTIVE.brandName,
      subtitle: SEED_COLLECTIVE.subtitle,
      heroKicker: SEED_COLLECTIVE.heroKicker,
      heroTitle: SEED_COLLECTIVE.heroTitle,
      heroDescription: SEED_COLLECTIVE.heroDescription,
      heroBadgeLeft: SEED_COLLECTIVE.heroBadgeLeft,
      heroBadgeRight: SEED_COLLECTIVE.heroBadgeRight,
      heroImageId,
      ...(existingCollective?.heroImageAlt === null
        ? {heroImageAlt: SEED_COLLECTIVE.heroImageAlt}
        : {}),
      aboutKicker: SEED_COLLECTIVE.aboutKicker,
      aboutTitle: SEED_COLLECTIVE.aboutTitle,
      aboutDescription: SEED_COLLECTIVE.aboutDescription,
      aboutTagLeft: SEED_COLLECTIVE.aboutTagLeft,
      aboutTagRight: SEED_COLLECTIVE.aboutTagRight,
      footerCopyright: SEED_COLLECTIVE.footerCopyright,
    },
    create: {
      id: SEED_COLLECTIVE.id,
      brandName: SEED_COLLECTIVE.brandName,
      subtitle: SEED_COLLECTIVE.subtitle,
      heroKicker: SEED_COLLECTIVE.heroKicker,
      heroTitle: SEED_COLLECTIVE.heroTitle,
      heroDescription: SEED_COLLECTIVE.heroDescription,
      heroBadgeLeft: SEED_COLLECTIVE.heroBadgeLeft,
      heroBadgeRight: SEED_COLLECTIVE.heroBadgeRight,
      heroImageId,
      heroImageAlt: SEED_COLLECTIVE.heroImageAlt,
      aboutKicker: SEED_COLLECTIVE.aboutKicker,
      aboutTitle: SEED_COLLECTIVE.aboutTitle,
      aboutDescription: SEED_COLLECTIVE.aboutDescription,
      aboutTagLeft: SEED_COLLECTIVE.aboutTagLeft,
      aboutTagRight: SEED_COLLECTIVE.aboutTagRight,
      footerCopyright: SEED_COLLECTIVE.footerCopyright,
    },
  });

  for (const projectData of SEED_PROJECTS) {
    console.log(`[Seed] Projeto: ${projectData.name} (${projectData.slug})`);

    const existingProject = await prisma.project.findUnique({
      where: {slug: projectData.slug},
      select: {cardDescription: true},
    });

    const project = await prisma.project.upsert({
      where: {slug: projectData.slug},
      update: {
        displayOrder: projectData.displayOrder,
        projectCode: projectData.projectCode,
        name: projectData.name,
        pageTitle: projectData.pageTitle,
        tagline: projectData.tagline,
        ...(existingProject?.cardDescription === null
          ? {cardDescription: projectData.cardDescription}
          : {}),
        homeCardVariant: projectData.homeCardVariant,
        aboutBadge: projectData.aboutBadge,
        aboutHeadline: projectData.aboutHeadline,
        aboutDescription: projectData.aboutDescription,
        aboutMetaLeft: projectData.aboutMetaLeft,
        aboutMetaRight: projectData.aboutMetaRight,
        aboutCardLabel: projectData.aboutCardLabel,
        aboutCardSublabel: projectData.aboutCardSublabel,
        sonicKicker: projectData.sonicKicker,
        sonicTitle: projectData.sonicTitle,
        sonicCardLabel: projectData.sonicCardLabel,
        sonicSignatureLabel: projectData.sonicSignatureLabel,
        sonicLayout: projectData.sonicLayout,
        catalogDescription: projectData.catalogDescription,
        downloadPublicDesc: projectData.downloadPublicDesc,
        downloadRestrictedDesc: projectData.downloadRestrictedDesc,
        djNetworkDescription: projectData.djNetworkDescription,
        status: 'PUBLISHED',
        isVisibleOnHome: projectData.isVisibleOnHome,
        showUpcomingSection: projectData.showUpcomingSection,
      },
      create: {
        slug: projectData.slug,
        displayOrder: projectData.displayOrder,
        projectCode: projectData.projectCode,
        name: projectData.name,
        pageTitle: projectData.pageTitle,
        tagline: projectData.tagline,
        cardDescription: projectData.cardDescription,
        homeCardVariant: projectData.homeCardVariant,
        aboutBadge: projectData.aboutBadge,
        aboutHeadline: projectData.aboutHeadline,
        aboutDescription: projectData.aboutDescription,
        aboutMetaLeft: projectData.aboutMetaLeft,
        aboutMetaRight: projectData.aboutMetaRight,
        aboutCardLabel: projectData.aboutCardLabel,
        aboutCardSublabel: projectData.aboutCardSublabel,
        sonicKicker: projectData.sonicKicker,
        sonicTitle: projectData.sonicTitle,
        sonicCardLabel: projectData.sonicCardLabel,
        sonicSignatureLabel: projectData.sonicSignatureLabel,
        sonicLayout: projectData.sonicLayout,
        catalogDescription: projectData.catalogDescription,
        downloadPublicDesc: projectData.downloadPublicDesc,
        downloadRestrictedDesc: projectData.downloadRestrictedDesc,
        djNetworkDescription: projectData.djNetworkDescription,
        status: 'PUBLISHED',
        isVisibleOnHome: projectData.isVisibleOnHome,
        showUpcomingSection: projectData.showUpcomingSection,
      },
    });

    await prisma.projectTheme.upsert({
      where: {projectId: project.id},
      update: {
        waveformVariant: projectData.theme.waveformVariant,
        radiusScale: projectData.theme.radiusScale,
        borderWeight: projectData.theme.borderWeight,
        headerStyle: projectData.theme.headerStyle,
        tokensJson: projectData.theme.tokens as unknown as object,
      },
      create: {
        projectId: project.id,
        waveformVariant: projectData.theme.waveformVariant,
        radiusScale: projectData.theme.radiusScale,
        borderWeight: projectData.theme.borderWeight,
        headerStyle: projectData.theme.headerStyle,
        tokensJson: projectData.theme.tokens as unknown as object,
      },
    });

    await prisma.projectSonicPillar.deleteMany({where: {projectId: project.id}});
    await prisma.projectSonicPillar.createMany({
      data: projectData.sonicPillars.map((pillar) => ({
        projectId: project.id,
        sortOrder: pillar.sortOrder,
        indexLabel: pillar.indexLabel,
        title: pillar.title,
        value: pillar.value,
      })),
    });

    for (const link of projectData.streamingLinks) {
      await prisma.projectStreamingLink.upsert({
        where: {
          projectId_platform: {
            projectId: project.id,
            platform: link.platform,
          },
        },
        update: {
          sortOrder: link.sortOrder,
        },
        create: {
          projectId: project.id,
          platform: link.platform,
          url: link.url,
          isActive: link.isActive,
          sortOrder: link.sortOrder,
        },
      });
    }

    for (const asset of projectData.assets) {
      const fileInfo = await storage.getFileInfo(asset.expectedRelativePath);
      if (!fileInfo || fileInfo.sizeBytes <= 0) {
        missingAssets++;
        console.warn(
          `[Seed][AUSENTE] ${projectData.slug} (${asset.slot}): ${asset.expectedRelativePath} não existe no storage local.`
        );
        continue;
      }

      const media = await prisma.mediaAsset.upsert({
        where: {relativePath: fileInfo.relativePath},
        update: {
          originalName: asset.originalName,
          storedFileName: fileInfo.storedFileName,
          extension: fileInfo.extension,
          mimeType: fileInfo.mimeType,
          sizeBytes: fileInfo.sizeBytes,
          visibility: 'PUBLIC',
          isProvisional: asset.isProvisional,
        },
        create: {
          originalName: asset.originalName,
          storedFileName: fileInfo.storedFileName,
          category: 'IMAGENS',
          projectId: project.id,
          relativePath: fileInfo.relativePath,
          extension: fileInfo.extension,
          mimeType: fileInfo.mimeType,
          sizeBytes: fileInfo.sizeBytes,
          visibility: 'PUBLIC',
          isProvisional: asset.isProvisional,
        },
      });

      await prisma.projectAsset.upsert({
        where: {
          projectId_slot: {
            projectId: project.id,
            slot: asset.slot,
          },
        },
        update: {
          mediaAssetId: media.id,
          altText: asset.altText,
          captionLeft: asset.captionLeft,
          captionRight: asset.captionRight,
          isProvisional: asset.isProvisional,
        },
        create: {
          projectId: project.id,
          mediaAssetId: media.id,
          slot: asset.slot,
          altText: asset.altText,
          captionLeft: asset.captionLeft,
          captionRight: asset.captionRight,
          isProvisional: asset.isProvisional,
        },
      });
      installedAssets++;
    }
  }

  console.log(
    `[Seed] Concluído. Assets locais vinculados: ${installedAssets} | Assets ausentes no storage (ignorados): ${missingAssets}.`
  );
}

main()
  .catch((error) => {
    console.error('[Seed] Erro:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
