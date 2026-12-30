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

export interface AdminProjectSoundIdentityDetailDTO {
  project: {
    id: string;
    slug: string;
    name: string;
    projectCode: string;
    status: string;
  };
  soundIdentity: SoundIdentityDTO | null;
}

export interface UpsertSoundIdentityPayload {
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

export interface CreateSoundGenrePayload {
  name: string;
  description: string | null;
}

export interface UpdateSoundGenrePayload {
  name?: string;
  description?: string | null;
}
