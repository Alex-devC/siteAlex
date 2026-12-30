export type SoundGenreType = 'PRIMARY' | 'SECONDARY';

export type SoundIdentityRegistrationStatus = 'NOT_REGISTERED' | 'DRAFT' | 'PUBLISHED';

export interface SoundGenreUsageProjectDTO {
  projectId: string;
  projectSlug: string;
  projectName: string;
  genreType: SoundGenreType;
}

export interface SoundGenreDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  usageCount: number;
  usedByProjects: SoundGenreUsageProjectDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface SoundIdentityGenreItemDTO {
  genreId: string;
  name: string;
  slug: string;
  description: string | null;
  genreType: SoundGenreType;
  sortOrder: number;
}

export interface SoundIdentityDTO {
  id: string;
  projectId: string;
  projectSlug: string;
  projectName: string;
  sectionTitle: string;
  essence: string;
  influences: string | null;
  productionCharacteristics: string | null;
  vocals: string | null;
  instrumentation: string | null;
  atmosphere: string | null;
  experience: string | null;
  highlights: string[];
  primaryGenres: SoundIdentityGenreItemDTO[];
  secondaryGenres: SoundIdentityGenreItemDTO[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicSoundIdentityDTO {
  projectSlug: string;
  projectName: string;
  sectionTitle: string;
  essence: string;
  influences: string | null;
  productionCharacteristics: string | null;
  vocals: string | null;
  instrumentation: string | null;
  atmosphere: string | null;
  experience: string | null;
  highlights: string[];
  primaryGenres: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
  }>;
  secondaryGenres: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
  }>;
  updatedAt: string;
}

export interface AdminProjectSoundIdentitySummaryDTO {
  projectId: string;
  projectSlug: string;
  projectName: string;
  projectCode: string;
  displayOrder: number;
  registrationStatus: SoundIdentityRegistrationStatus;
  primaryGenreCount: number;
  secondaryGenreCount: number;
  isPublished: boolean;
  soundIdentityId: string | null;
  sectionTitle: string | null;
  updatedAt: string | null;
}

export interface SoundIdentityProjectRef {
  id: string;
  slug: string;
  name: string;
  projectCode: string;
  displayOrder: number;
  status: string;
}

export interface UpsertSoundIdentityData {
  sectionTitle: string;
  essence: string;
  influences: string | null;
  productionCharacteristics: string | null;
  vocals: string | null;
  instrumentation: string | null;
  atmosphere: string | null;
  experience: string | null;
  highlights: string[];
  primaryGenreIds: string[];
  secondaryGenreIds: string[];
  isPublished: boolean;
}

export interface CreateSoundGenreData {
  name: string;
  slug: string;
  description: string | null;
}

export interface UpdateSoundGenreData {
  name?: string;
  slug?: string;
  description?: string | null;
}

export interface SoundIdentityRepository {
  listProjects(): Promise<SoundIdentityProjectRef[]>;
  getProjectById(projectId: string): Promise<SoundIdentityProjectRef | null>;
  getProjectBySlug(slug: string): Promise<SoundIdentityProjectRef | null>;

  listAllIdentities(): Promise<SoundIdentityDTO[]>;
  getIdentityByProjectId(projectId: string): Promise<SoundIdentityDTO | null>;
  getPublishedIdentityByProjectSlug(slug: string): Promise<PublicSoundIdentityDTO | null>;
  upsertIdentity(projectId: string, data: UpsertSoundIdentityData): Promise<SoundIdentityDTO>;
  deleteIdentityByProjectId(projectId: string): Promise<boolean>;

  listGenres(): Promise<SoundGenreDTO[]>;
  getGenreById(id: string): Promise<SoundGenreDTO | null>;
  getGenreBySlug(slug: string): Promise<SoundGenreDTO | null>;
  createGenre(data: CreateSoundGenreData): Promise<SoundGenreDTO>;
  updateGenre(id: string, data: UpdateSoundGenreData): Promise<SoundGenreDTO>;
  deleteGenre(id: string, detachFromIdentities: boolean): Promise<void>;
}

/**
 * Normaliza nome de gênero (remove espaços extras internos e nas extremidades).
 */
export function normalizeGenreName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/**
 * Gera slug canônico em minúsculas, sem acentos, para impedir duplicações por
 * diferenças de maiúsculas, minúsculas, espaços ou diacríticos.
 */
export function slugifyGenreName(raw: string): string {
  return normalizeGenreName(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeHighlights(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}
