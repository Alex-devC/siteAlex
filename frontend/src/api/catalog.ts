import {clientEnv} from '../config/env';
import type {
  CatalogProjectSummaryDTO,
  CreateTrackPayload,
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  RecordingDTO,
  ReleaseDTO,
  TrackDTO,
  TrackFilterParams,
  UpdateTrackPayload,
  VersionTypeDTO,
} from '../types/catalog';
import {ApiClientError} from './client';

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

async function catalogRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${clientEnv.apiBaseUrl}/catalog${path}`;
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? {'Content-Type': 'application/json'} : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let errorBody: ApiErrorBody | null = null;
    try {
      errorBody = (await response.json()) as ApiErrorBody;
    } catch {
      errorBody = null;
    }

    throw new ApiClientError(
      response.status,
      errorBody?.error?.code ?? 'REQUEST_FAILED',
      errorBody?.error?.message ?? 'Não foi possível concluir a solicitação agora.',
      errorBody?.error?.details
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json()) as {data: T};
  return payload.data;
}

export function formatApiErrorDetails(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (Array.isArray(error.details) && error.details.length > 0) {
      const messages = error.details
        .map((item) => {
          if (item && typeof item === 'object' && 'message' in item) {
            return String((item as {message: unknown}).message);
          }
          return null;
        })
        .filter((m): m is string => Boolean(m));
      if (messages.length > 0) {
        return `${error.message} (${messages.join(' · ')})`;
      }
    }
    return error.message;
  }
  return 'Não foi possível conectar à API do catálogo.';
}

export function fetchCatalogProjects(): Promise<CatalogProjectSummaryDTO[]> {
  return catalogRequest<CatalogProjectSummaryDTO[]>('/projects');
}

export function fetchVersionTypes(onlyActive = false): Promise<VersionTypeDTO[]> {
  const qs = onlyActive ? '?onlyActive=true' : '';
  return catalogRequest<VersionTypeDTO[]>(`/version-types${qs}`);
}

export function fetchExternalPlatforms(): Promise<ExternalPlatformDTO[]> {
  return catalogRequest<ExternalPlatformDTO[]>('/platforms');
}

export function fetchCatalogTracks(params: TrackFilterParams = {}): Promise<TrackDTO[]> {
  const searchParams = new URLSearchParams();
  if (params.projectId) searchParams.set('projectId', params.projectId);
  if (params.trackType) searchParams.set('trackType', params.trackType);
  if (params.status) searchParams.set('status', params.status);
  if (params.accessLevel) searchParams.set('accessLevel', params.accessLevel);
  if (params.search?.trim()) searchParams.set('search', params.search.trim());
  if (params.includeVersions) searchParams.set('includeVersions', 'true');
  const qs = searchParams.toString();
  return catalogRequest<TrackDTO[]>(`/tracks${qs ? `?${qs}` : ''}`);
}

export function searchPrimaryTracks(params: {
  projectId: string;
  search?: string;
}): Promise<TrackDTO[]> {
  const searchParams = new URLSearchParams();
  searchParams.set('projectId', params.projectId);
  if (params.search?.trim()) {
    searchParams.set('search', params.search.trim());
  }
  return catalogRequest<TrackDTO[]>(`/tracks/primaries?${searchParams.toString()}`);
}

export function fetchCatalogTrackById(id: string, includeVersions = true): Promise<TrackDTO> {
  const qs = includeVersions ? '?includeVersions=true' : '?includeVersions=false';
  return catalogRequest<TrackDTO>(`/tracks/${encodeURIComponent(id)}${qs}`);
}

export function createCatalogTrack(payload: CreateTrackPayload): Promise<TrackDTO> {
  return catalogRequest<TrackDTO>('/tracks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCatalogTrack(id: string, payload: UpdateTrackPayload): Promise<TrackDTO> {
  return catalogRequest<TrackDTO>(`/tracks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function archiveCatalogTrack(id: string): Promise<TrackDTO> {
  return updateCatalogTrack(id, {status: 'ARCHIVED'});
}

export function deleteCatalogTrack(id: string): Promise<void> {
  return catalogRequest<void>(`/tracks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchCatalogRecordings(): Promise<RecordingDTO[]> {
  return catalogRequest<RecordingDTO[]>('/recordings');
}

export function fetchCatalogReleases(): Promise<ReleaseDTO[]> {
  return catalogRequest<ReleaseDTO[]>('/releases');
}

export function fetchCatalogPublications(): Promise<ExternalPublicationDTO[]> {
  return catalogRequest<ExternalPublicationDTO[]>('/publications');
}
