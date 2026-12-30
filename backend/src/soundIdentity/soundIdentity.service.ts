import {AppError} from '../middlewares/errorHandler.js';
import type {
  CreateSoundGenreInput,
  UpdateSoundGenreInput,
  UpsertSoundIdentityInput,
} from './soundIdentity.schemas.js';
import {
  normalizeGenreName,
  normalizeHighlights,
  slugifyGenreName,
  type AdminProjectSoundIdentitySummaryDTO,
  type PublicSoundIdentityDTO,
  type SoundGenreDTO,
  type SoundIdentityDTO,
  type SoundIdentityRepository,
} from './soundIdentity.types.js';

export class SoundIdentityService {
  constructor(private readonly repo: SoundIdentityRepository) {}

  public async listProjectSummaries(): Promise<AdminProjectSoundIdentitySummaryDTO[]> {
    const [projects, identities] = await Promise.all([
      this.repo.listProjects(),
      this.repo.listAllIdentities(),
    ]);

    const byProjectId = new Map(identities.map((i) => [i.projectId, i]));

    return projects.map((project) => {
      const identity = byProjectId.get(project.id) ?? null;
      return {
        projectId: project.id,
        projectSlug: project.slug,
        projectName: project.name,
        projectCode: project.projectCode,
        displayOrder: project.displayOrder,
        registrationStatus: !identity
          ? 'NOT_REGISTERED'
          : identity.isPublished
            ? 'PUBLISHED'
            : 'DRAFT',
        primaryGenreCount: identity?.primaryGenres.length ?? 0,
        secondaryGenreCount: identity?.secondaryGenres.length ?? 0,
        isPublished: identity?.isPublished ?? false,
        soundIdentityId: identity?.id ?? null,
        sectionTitle: identity?.sectionTitle ?? null,
        updatedAt: identity?.updatedAt ?? null,
      };
    });
  }

  public async getAdminByProjectId(projectId: string): Promise<{
    project: {id: string; slug: string; name: string; projectCode: string; status: string};
    soundIdentity: SoundIdentityDTO | null;
  }> {
    const project = await this.repo.getProjectById(projectId);
    if (!project) {
      throw new AppError('Projeto não encontrado.', {
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
    }
    const soundIdentity = await this.repo.getIdentityByProjectId(project.id);
    return {
      project: {
        id: project.id,
        slug: project.slug,
        name: project.name,
        projectCode: project.projectCode,
        status: project.status,
      },
      soundIdentity,
    };
  }

  public async upsertByProjectId(
    projectId: string,
    input: UpsertSoundIdentityInput
  ): Promise<SoundIdentityDTO> {
    const project = await this.repo.getProjectById(projectId);
    if (!project) {
      throw new AppError('Projeto não encontrado.', {
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
    }

    // Valida existência de todos os gêneros informados e impede repetição entre PRIMARY/SECONDARY
    const allIds = [...new Set([...input.primaryGenreIds, ...input.secondaryGenreIds])];
    if (allIds.length > 0) {
      const existingGenres = await this.repo.listGenres();
      const validIds = new Set(existingGenres.map((g) => g.id));
      const missingIds = allIds.filter((id) => !validIds.has(id));
      if (missingIds.length > 0) {
        throw new AppError('Um ou mais gêneros selecionados não existem.', {
          statusCode: 400,
          code: 'INVALID_GENRE_IDS',
          details: {missingIds},
        });
      }
    }

    return this.repo.upsertIdentity(project.id, {
      sectionTitle: input.sectionTitle.trim(),
      essence: input.essence.trim(),
      influences: input.influences,
      productionCharacteristics: input.productionCharacteristics,
      vocals: input.vocals,
      instrumentation: input.instrumentation,
      atmosphere: input.atmosphere,
      experience: input.experience,
      highlights: normalizeHighlights(input.highlights),
      primaryGenreIds: input.primaryGenreIds,
      secondaryGenreIds: input.secondaryGenreIds,
      isPublished: input.isPublished,
    });
  }

  public async deleteByProjectId(projectId: string): Promise<void> {
    const project = await this.repo.getProjectById(projectId);
    if (!project) {
      throw new AppError('Projeto não encontrado.', {
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
    }
    const deleted = await this.repo.deleteIdentityByProjectId(project.id);
    if (!deleted) {
      throw new AppError('Este projeto ainda não possui identidade sonora cadastrada.', {
        statusCode: 404,
        code: 'SOUND_IDENTITY_NOT_FOUND',
      });
    }
  }

  public async getPublicByProjectSlug(slug: string): Promise<PublicSoundIdentityDTO | null> {
    const normalized = slug.trim().toLowerCase();
    if (!normalized || !/^[a-z0-9-]+$/.test(normalized)) {
      return null;
    }
    return this.repo.getPublishedIdentityByProjectSlug(normalized);
  }

  public listGenres(): Promise<SoundGenreDTO[]> {
    return this.repo.listGenres();
  }

  public async createGenre(input: CreateSoundGenreInput): Promise<SoundGenreDTO> {
    const name = normalizeGenreName(input.name);
    const slug = slugifyGenreName(name);
    if (!slug) {
      throw new AppError('Nome de gênero inválido.', {
        statusCode: 400,
        code: 'INVALID_GENRE_NAME',
      });
    }

    const existing = await this.repo.getGenreBySlug(slug);
    if (existing) {
      throw new AppError(`Já existe um gênero cadastrado como "${existing.name}".`, {
        statusCode: 409,
        code: 'DUPLICATE_GENRE',
        details: {existingGenre: {id: existing.id, name: existing.name, slug: existing.slug}},
      });
    }

    return this.repo.createGenre({
      name,
      slug,
      description: input.description,
    });
  }

  public async updateGenre(id: string, input: UpdateSoundGenreInput): Promise<SoundGenreDTO> {
    const existing = await this.repo.getGenreById(id);
    if (!existing) {
      throw new AppError('Gênero não encontrado.', {
        statusCode: 404,
        code: 'GENRE_NOT_FOUND',
      });
    }

    const patch: {name?: string; slug?: string; description?: string | null} = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeGenreName(input.name);
      const nextSlug = slugifyGenreName(normalizedName);
      if (!nextSlug) {
        throw new AppError('Nome de gênero inválido.', {
          statusCode: 400,
          code: 'INVALID_GENRE_NAME',
        });
      }
      if (nextSlug !== existing.slug) {
        const collision = await this.repo.getGenreBySlug(nextSlug);
        if (collision && collision.id !== id) {
          throw new AppError(`Já existe outro gênero cadastrado como "${collision.name}".`, {
            statusCode: 409,
            code: 'DUPLICATE_GENRE',
            details: {existingGenre: {id: collision.id, name: collision.name, slug: collision.slug}},
          });
        }
      }
      patch.name = normalizedName;
      patch.slug = nextSlug;
    }

    if (input.description !== undefined) {
      patch.description = input.description;
    }

    return this.repo.updateGenre(id, patch);
  }

  public async deleteGenre(id: string, forceDetach: boolean): Promise<void> {
    const existing = await this.repo.getGenreById(id);
    if (!existing) {
      throw new AppError('Gênero não encontrado.', {
        statusCode: 404,
        code: 'GENRE_NOT_FOUND',
      });
    }

    if (existing.usageCount > 0 && !forceDetach) {
      throw new AppError(
        `O gênero "${existing.name}" está em uso por ${existing.usageCount} projeto(s). Confirme para desvincular e excluir.`,
        {
          statusCode: 409,
          code: 'GENRE_IN_USE',
          details: {
            genre: {id: existing.id, name: existing.name, slug: existing.slug},
            projects: existing.usedByProjects,
          },
        }
      );
    }

    await this.repo.deleteGenre(id, forceDetach);
  }
}
