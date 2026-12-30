import crypto from 'node:crypto';
import type {
  CreateSoundGenreData,
  PublicSoundIdentityDTO,
  SoundGenreDTO,
  SoundGenreType,
  SoundGenreUsageProjectDTO,
  SoundIdentityDTO,
  SoundIdentityGenreItemDTO,
  SoundIdentityProjectRef,
  SoundIdentityRepository,
  UpdateSoundGenreData,
  UpsertSoundIdentityData,
} from './soundIdentity.types.js';

interface StoredGenre {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

interface StoredIdentity {
  id: string;
  projectId: string;
  sectionTitle: string;
  essence: string;
  influences: string | null;
  productionCharacteristics: string | null;
  vocals: string | null;
  instrumentation: string | null;
  atmosphere: string | null;
  experience: string | null;
  highlights: string[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredIdentityGenre {
  id: string;
  soundIdentityId: string;
  genreId: string;
  genreType: SoundGenreType;
  sortOrder: number;
}

export class InMemorySoundIdentityRepository implements SoundIdentityRepository {
  private readonly projects = new Map<string, SoundIdentityProjectRef>();
  private readonly genres = new Map<string, StoredGenre>();
  private readonly identities = new Map<string, StoredIdentity>();
  private readonly links = new Map<string, StoredIdentityGenre>();

  constructor(projects: SoundIdentityProjectRef[] = []) {
    for (const p of projects) {
      this.projects.set(p.id, {...p});
    }
  }

  private buildGenreDto(genre: StoredGenre): SoundGenreDTO {
    const usedByProjects: SoundGenreUsageProjectDTO[] = [];
    for (const link of this.links.values()) {
      if (link.genreId !== genre.id) continue;
      const identity = this.identities.get(link.soundIdentityId);
      if (!identity) continue;
      const project = this.projects.get(identity.projectId);
      if (!project) continue;
      usedByProjects.push({
        projectId: project.id,
        projectSlug: project.slug,
        projectName: project.name,
        genreType: link.genreType,
      });
    }
    usedByProjects.sort((a, b) => a.projectName.localeCompare(b.projectName, 'pt-BR'));

    return {
      ...genre,
      usageCount: usedByProjects.length,
      usedByProjects,
    };
  }

  private buildIdentityDto(identity: StoredIdentity): SoundIdentityDTO {
    const project = this.projects.get(identity.projectId);
    const items: SoundIdentityGenreItemDTO[] = [];
    for (const link of this.links.values()) {
      if (link.soundIdentityId !== identity.id) continue;
      const genre = this.genres.get(link.genreId);
      if (!genre) continue;
      items.push({
        genreId: genre.id,
        name: genre.name,
        slug: genre.slug,
        description: genre.description,
        genreType: link.genreType,
        sortOrder: link.sortOrder,
      });
    }
    const primaryGenres = items
      .filter((i) => i.genreType === 'PRIMARY')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const secondaryGenres = items
      .filter((i) => i.genreType === 'SECONDARY')
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      ...identity,
      projectSlug: project?.slug ?? '',
      projectName: project?.name ?? '',
      highlights: [...identity.highlights],
      primaryGenres,
      secondaryGenres,
    };
  }

  public async listProjects(): Promise<SoundIdentityProjectRef[]> {
    return [...this.projects.values()].sort((a, b) => a.displayOrder - b.displayOrder);
  }

  public async getProjectById(projectId: string): Promise<SoundIdentityProjectRef | null> {
    return this.projects.get(projectId) ?? null;
  }

  public async getProjectBySlug(slug: string): Promise<SoundIdentityProjectRef | null> {
    const normalized = slug.trim().toLowerCase();
    for (const project of this.projects.values()) {
      if (project.slug === normalized) return project;
    }
    return null;
  }

  public async listAllIdentities(): Promise<SoundIdentityDTO[]> {
    return [...this.identities.values()].map((i) => this.buildIdentityDto(i));
  }

  public async getIdentityByProjectId(projectId: string): Promise<SoundIdentityDTO | null> {
    for (const identity of this.identities.values()) {
      if (identity.projectId === projectId) {
        return this.buildIdentityDto(identity);
      }
    }
    return null;
  }

  public async getPublishedIdentityByProjectSlug(
    slug: string
  ): Promise<PublicSoundIdentityDTO | null> {
    const project = await this.getProjectBySlug(slug);
    if (!project || project.status !== 'PUBLISHED') {
      return null;
    }
    const identity = await this.getIdentityByProjectId(project.id);
    if (!identity || !identity.isPublished) {
      return null;
    }
    return {
      projectSlug: project.slug,
      projectName: project.name,
      sectionTitle: identity.sectionTitle,
      essence: identity.essence,
      influences: identity.influences,
      productionCharacteristics: identity.productionCharacteristics,
      vocals: identity.vocals,
      instrumentation: identity.instrumentation,
      atmosphere: identity.atmosphere,
      experience: identity.experience,
      highlights: [...identity.highlights],
      primaryGenres: identity.primaryGenres.map((g) => ({
        id: g.genreId,
        name: g.name,
        slug: g.slug,
        description: g.description,
      })),
      secondaryGenres: identity.secondaryGenres.map((g) => ({
        id: g.genreId,
        name: g.name,
        slug: g.slug,
        description: g.description,
      })),
      updatedAt: identity.updatedAt,
    };
  }

  public async upsertIdentity(
    projectId: string,
    data: UpsertSoundIdentityData
  ): Promise<SoundIdentityDTO> {
    const now = new Date().toISOString();
    let existing: StoredIdentity | null = null;
    for (const identity of this.identities.values()) {
      if (identity.projectId === projectId) {
        existing = identity;
        break;
      }
    }

    const record: StoredIdentity = existing
      ? {
          ...existing,
          sectionTitle: data.sectionTitle,
          essence: data.essence,
          influences: data.influences,
          productionCharacteristics: data.productionCharacteristics,
          vocals: data.vocals,
          instrumentation: data.instrumentation,
          atmosphere: data.atmosphere,
          experience: data.experience,
          highlights: [...data.highlights],
          isPublished: data.isPublished,
          updatedAt: now,
        }
      : {
          id: `sid_${crypto.randomBytes(8).toString('hex')}`,
          projectId,
          sectionTitle: data.sectionTitle,
          essence: data.essence,
          influences: data.influences,
          productionCharacteristics: data.productionCharacteristics,
          vocals: data.vocals,
          instrumentation: data.instrumentation,
          atmosphere: data.atmosphere,
          experience: data.experience,
          highlights: [...data.highlights],
          isPublished: data.isPublished,
          createdAt: now,
          updatedAt: now,
        };

    this.identities.set(record.id, record);

    // Substitui vínculos N:N de forma atômica (garante sem duplicação entre PRIMARY e SECONDARY)
    for (const [linkId, link] of this.links.entries()) {
      if (link.soundIdentityId === record.id) {
        this.links.delete(linkId);
      }
    }

    data.primaryGenreIds.forEach((genreId, idx) => {
      const linkId = `sig_${crypto.randomBytes(8).toString('hex')}`;
      this.links.set(linkId, {
        id: linkId,
        soundIdentityId: record.id,
        genreId,
        genreType: 'PRIMARY',
        sortOrder: idx,
      });
    });

    data.secondaryGenreIds.forEach((genreId, idx) => {
      const linkId = `sig_${crypto.randomBytes(8).toString('hex')}`;
      this.links.set(linkId, {
        id: linkId,
        soundIdentityId: record.id,
        genreId,
        genreType: 'SECONDARY',
        sortOrder: idx,
      });
    });

    return this.buildIdentityDto(record);
  }

  public async deleteIdentityByProjectId(projectId: string): Promise<boolean> {
    let targetId: string | null = null;
    for (const [id, identity] of this.identities.entries()) {
      if (identity.projectId === projectId) {
        targetId = id;
        break;
      }
    }
    if (!targetId) return false;

    for (const [linkId, link] of this.links.entries()) {
      if (link.soundIdentityId === targetId) {
        this.links.delete(linkId);
      }
    }
    this.identities.delete(targetId);
    return true;
  }

  public async listGenres(): Promise<SoundGenreDTO[]> {
    return [...this.genres.values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .map((g) => this.buildGenreDto(g));
  }

  public async getGenreById(id: string): Promise<SoundGenreDTO | null> {
    const found = this.genres.get(id);
    return found ? this.buildGenreDto(found) : null;
  }

  public async getGenreBySlug(slug: string): Promise<SoundGenreDTO | null> {
    for (const genre of this.genres.values()) {
      if (genre.slug === slug) return this.buildGenreDto(genre);
    }
    return null;
  }

  public async createGenre(data: CreateSoundGenreData): Promise<SoundGenreDTO> {
    const now = new Date().toISOString();
    const record: StoredGenre = {
      id: `sg_${crypto.randomBytes(8).toString('hex')}`,
      name: data.name,
      slug: data.slug,
      description: data.description,
      createdAt: now,
      updatedAt: now,
    };
    this.genres.set(record.id, record);
    return this.buildGenreDto(record);
  }

  public async updateGenre(id: string, data: UpdateSoundGenreData): Promise<SoundGenreDTO> {
    const existing = this.genres.get(id);
    if (!existing) {
      throw new Error(`SoundGenre ${id} não encontrado.`);
    }
    const updated: StoredGenre = {
      ...existing,
      ...(data.name !== undefined ? {name: data.name} : {}),
      ...(data.slug !== undefined ? {slug: data.slug} : {}),
      ...(data.description !== undefined ? {description: data.description} : {}),
      updatedAt: new Date().toISOString(),
    };
    this.genres.set(id, updated);
    return this.buildGenreDto(updated);
  }

  public async deleteGenre(id: string, detachFromIdentities: boolean): Promise<void> {
    if (detachFromIdentities) {
      for (const [linkId, link] of this.links.entries()) {
        if (link.genreId === id) {
          this.links.delete(linkId);
        }
      }
    }
    this.genres.delete(id);
  }
}
