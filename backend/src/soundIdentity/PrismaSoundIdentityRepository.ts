import type {Prisma} from '@prisma/client';
import {getPrismaClient} from '../db/prisma.js';
import {AppError} from '../middlewares/errorHandler.js';
import {
  normalizeHighlights,
  type CreateSoundGenreData,
  type PublicSoundIdentityDTO,
  type SoundGenreDTO,
  type SoundGenreUsageProjectDTO,
  type SoundIdentityDTO,
  type SoundIdentityProjectRef,
  type SoundIdentityRepository,
  type UpdateSoundGenreData,
  type UpsertSoundIdentityData,
} from './soundIdentity.types.js';

export function isSoundIdentityTableMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as {code?: unknown}).code ?? '') : '';
  if (code === 'P2021') return true;
  const message = 'message' in error ? String((error as {message?: unknown}).message ?? '') : '';
  return (
    message.includes('42P01') ||
    (message.includes('does not exist') &&
      (message.includes('SoundIdentity') ||
        message.includes('SoundGenre') ||
        message.includes('SoundIdentityGenre')))
  );
}

function wrapMigrationPending(error: unknown): never {
  if (isSoundIdentityTableMissingError(error)) {
    throw new AppError(
      'As tabelas de Identidade Sonora ainda não foram criadas no banco de dados. Aplique a migration 20261229200000_add_sound_identity após autorização.',
      {statusCode: 503, code: 'SOUND_IDENTITY_MIGRATION_PENDING'}
    );
  }
  throw error;
}

const IDENTITY_INCLUDE = {
  project: {
    select: {
      id: true,
      slug: true,
      name: true,
    },
  },
  genres: {
    orderBy: [{genreType: 'asc' as const}, {sortOrder: 'asc' as const}],
    include: {
      genre: true,
    },
  },
};

type IdentityWithRelations = Prisma.SoundIdentityGetPayload<{
  include: typeof IDENTITY_INCLUDE;
}>;

type GenreWithUsage = Prisma.SoundGenreGetPayload<{
  include: {
    identities: {
      include: {
        soundIdentity: {
          include: {
            project: {
              select: {id: true; slug: true; name: true};
            };
          };
        };
      };
    };
  };
}>;

function mapIdentityDto(row: IdentityWithRelations): SoundIdentityDTO {
  const primaryGenres = row.genres
    .filter((g) => g.genreType === 'PRIMARY')
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => ({
      genreId: g.genre.id,
      name: g.genre.name,
      slug: g.genre.slug,
      description: g.genre.description,
      genreType: 'PRIMARY' as const,
      sortOrder: g.sortOrder,
    }));

  const secondaryGenres = row.genres
    .filter((g) => g.genreType === 'SECONDARY')
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => ({
      genreId: g.genre.id,
      name: g.genre.name,
      slug: g.genre.slug,
      description: g.genre.description,
      genreType: 'SECONDARY' as const,
      sortOrder: g.sortOrder,
    }));

  return {
    id: row.id,
    projectId: row.projectId,
    projectSlug: row.project.slug,
    projectName: row.project.name,
    sectionTitle: row.sectionTitle,
    essence: row.essence,
    influences: row.influences,
    productionCharacteristics: row.productionCharacteristics,
    vocals: row.vocals,
    instrumentation: row.instrumentation,
    atmosphere: row.atmosphere,
    experience: row.experience,
    highlights: normalizeHighlights(row.highlights),
    primaryGenres,
    secondaryGenres,
    isPublished: row.isPublished,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapGenreDto(row: GenreWithUsage): SoundGenreDTO {
  const usedByProjects: SoundGenreUsageProjectDTO[] = row.identities
    .map((link) => ({
      projectId: link.soundIdentity.project.id,
      projectSlug: link.soundIdentity.project.slug,
      projectName: link.soundIdentity.project.name,
      genreType: link.genreType,
    }))
    .sort((a, b) => a.projectName.localeCompare(b.projectName, 'pt-BR'));

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    usageCount: usedByProjects.length,
    usedByProjects,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaSoundIdentityRepository implements SoundIdentityRepository {
  public async listProjects(): Promise<SoundIdentityProjectRef[]> {
    const prisma = getPrismaClient();
    return prisma.project.findMany({
      orderBy: {displayOrder: 'asc'},
      select: {
        id: true,
        slug: true,
        name: true,
        projectCode: true,
        displayOrder: true,
        status: true,
      },
    });
  }

  public async getProjectById(projectId: string): Promise<SoundIdentityProjectRef | null> {
    const prisma = getPrismaClient();
    return prisma.project.findUnique({
      where: {id: projectId},
      select: {
        id: true,
        slug: true,
        name: true,
        projectCode: true,
        displayOrder: true,
        status: true,
      },
    });
  }

  public async getProjectBySlug(slug: string): Promise<SoundIdentityProjectRef | null> {
    const prisma = getPrismaClient();
    return prisma.project.findUnique({
      where: {slug: slug.trim().toLowerCase()},
      select: {
        id: true,
        slug: true,
        name: true,
        projectCode: true,
        displayOrder: true,
        status: true,
      },
    });
  }

  public async listAllIdentities(): Promise<SoundIdentityDTO[]> {
    const prisma = getPrismaClient();
    try {
      const rows = await prisma.soundIdentity.findMany({
        include: IDENTITY_INCLUDE,
      });
      return rows.map(mapIdentityDto);
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async getIdentityByProjectId(projectId: string): Promise<SoundIdentityDTO | null> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.soundIdentity.findUnique({
        where: {projectId},
        include: IDENTITY_INCLUDE,
      });
      return row ? mapIdentityDto(row) : null;
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async getPublishedIdentityByProjectSlug(
    slug: string
  ): Promise<PublicSoundIdentityDTO | null> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.soundIdentity.findFirst({
        where: {
          isPublished: true,
          project: {
            slug: slug.trim().toLowerCase(),
            status: 'PUBLISHED',
          },
        },
        include: IDENTITY_INCLUDE,
      });
      if (!row) return null;

      const mapped = mapIdentityDto(row);
      return {
        projectSlug: mapped.projectSlug,
        projectName: mapped.projectName,
        sectionTitle: mapped.sectionTitle,
        essence: mapped.essence,
        influences: mapped.influences,
        productionCharacteristics: mapped.productionCharacteristics,
        vocals: mapped.vocals,
        instrumentation: mapped.instrumentation,
        atmosphere: mapped.atmosphere,
        experience: mapped.experience,
        highlights: mapped.highlights,
        primaryGenres: mapped.primaryGenres.map((g) => ({
          id: g.genreId,
          name: g.name,
          slug: g.slug,
          description: g.description,
        })),
        secondaryGenres: mapped.secondaryGenres.map((g) => ({
          id: g.genreId,
          name: g.name,
          slug: g.slug,
          description: g.description,
        })),
        updatedAt: mapped.updatedAt,
      };
    } catch (error) {
      if (isSoundIdentityTableMissingError(error)) {
        return null;
      }
      throw error;
    }
  }

  public async upsertIdentity(
    projectId: string,
    data: UpsertSoundIdentityData
  ): Promise<SoundIdentityDTO> {
    const prisma = getPrismaClient();
    try {
      const result = await prisma.$transaction(async (tx) => {
        const identity = await tx.soundIdentity.upsert({
          where: {projectId},
          create: {
            projectId,
            sectionTitle: data.sectionTitle,
            essence: data.essence,
            influences: data.influences,
            productionCharacteristics: data.productionCharacteristics,
            vocals: data.vocals,
            instrumentation: data.instrumentation,
            atmosphere: data.atmosphere,
            experience: data.experience,
            highlights: data.highlights as Prisma.InputJsonValue,
            isPublished: data.isPublished,
          },
          update: {
            sectionTitle: data.sectionTitle,
            essence: data.essence,
            influences: data.influences,
            productionCharacteristics: data.productionCharacteristics,
            vocals: data.vocals,
            instrumentation: data.instrumentation,
            atmosphere: data.atmosphere,
            experience: data.experience,
            highlights: data.highlights as Prisma.InputJsonValue,
            isPublished: data.isPublished,
          },
        });

        await tx.soundIdentityGenre.deleteMany({
          where: {soundIdentityId: identity.id},
        });

        const genreRows = [
          ...data.primaryGenreIds.map((genreId, sortOrder) => ({
            soundIdentityId: identity.id,
            genreId,
            genreType: 'PRIMARY' as const,
            sortOrder,
          })),
          ...data.secondaryGenreIds.map((genreId, sortOrder) => ({
            soundIdentityId: identity.id,
            genreId,
            genreType: 'SECONDARY' as const,
            sortOrder,
          })),
        ];

        if (genreRows.length > 0) {
          await tx.soundIdentityGenre.createMany({
            data: genreRows,
          });
        }

        return tx.soundIdentity.findUniqueOrThrow({
          where: {id: identity.id},
          include: IDENTITY_INCLUDE,
        });
      });

      return mapIdentityDto(result);
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async deleteIdentityByProjectId(projectId: string): Promise<boolean> {
    const prisma = getPrismaClient();
    try {
      const existing = await prisma.soundIdentity.findUnique({
        where: {projectId},
        select: {id: true},
      });
      if (!existing) return false;
      await prisma.soundIdentity.delete({
        where: {id: existing.id},
      });
      return true;
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async listGenres(): Promise<SoundGenreDTO[]> {
    const prisma = getPrismaClient();
    try {
      const rows = await prisma.soundGenre.findMany({
        orderBy: {name: 'asc'},
        include: {
          identities: {
            include: {
              soundIdentity: {
                include: {
                  project: {select: {id: true, slug: true, name: true}},
                },
              },
            },
          },
        },
      });
      return rows.map(mapGenreDto);
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async getGenreById(id: string): Promise<SoundGenreDTO | null> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.soundGenre.findUnique({
        where: {id},
        include: {
          identities: {
            include: {
              soundIdentity: {
                include: {
                  project: {select: {id: true, slug: true, name: true}},
                },
              },
            },
          },
        },
      });
      return row ? mapGenreDto(row) : null;
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async getGenreBySlug(slug: string): Promise<SoundGenreDTO | null> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.soundGenre.findUnique({
        where: {slug},
        include: {
          identities: {
            include: {
              soundIdentity: {
                include: {
                  project: {select: {id: true, slug: true, name: true}},
                },
              },
            },
          },
        },
      });
      return row ? mapGenreDto(row) : null;
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async createGenre(data: CreateSoundGenreData): Promise<SoundGenreDTO> {
    const prisma = getPrismaClient();
    try {
      const created = await prisma.soundGenre.create({
        data: {
          name: data.name,
          slug: data.slug,
          description: data.description,
        },
        include: {
          identities: {
            include: {
              soundIdentity: {
                include: {
                  project: {select: {id: true, slug: true, name: true}},
                },
              },
            },
          },
        },
      });
      return mapGenreDto(created);
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async updateGenre(id: string, data: UpdateSoundGenreData): Promise<SoundGenreDTO> {
    const prisma = getPrismaClient();
    try {
      const updated = await prisma.soundGenre.update({
        where: {id},
        data: {
          ...(data.name !== undefined ? {name: data.name} : {}),
          ...(data.slug !== undefined ? {slug: data.slug} : {}),
          ...(data.description !== undefined ? {description: data.description} : {}),
        },
        include: {
          identities: {
            include: {
              soundIdentity: {
                include: {
                  project: {select: {id: true, slug: true, name: true}},
                },
              },
            },
          },
        },
      });
      return mapGenreDto(updated);
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }

  public async deleteGenre(id: string, detachFromIdentities: boolean): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.$transaction(async (tx) => {
        if (detachFromIdentities) {
          await tx.soundIdentityGenre.deleteMany({where: {genreId: id}});
        }
        await tx.soundGenre.delete({where: {id}});
      });
    } catch (error) {
      return wrapMigrationPending(error);
    }
  }
}
