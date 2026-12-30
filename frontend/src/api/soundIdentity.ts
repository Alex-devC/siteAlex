import {clientEnv} from '../config/env';
import type {
  AdminProjectSoundIdentityDetailDTO,
  AdminProjectSoundIdentitySummaryDTO,
  CreateSoundGenrePayload,
  SoundGenreDTO,
  SoundIdentityDTO,
  UpdateSoundGenrePayload,
  UpsertSoundIdentityPayload,
} from '../types/soundIdentity';
import {ApiClientError} from './client';

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

async function soundIdentityRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${clientEnv.apiBaseUrl}${path}`;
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

export function fetchAdminProjectSoundIdentities(): Promise<
  AdminProjectSoundIdentitySummaryDTO[]
> {
  return soundIdentityRequest<AdminProjectSoundIdentitySummaryDTO[]>(
    '/admin/projects/sound-identities'
  );
}

export function fetchAdminSoundIdentity(
  projectId: string
): Promise<AdminProjectSoundIdentityDetailDTO> {
  return soundIdentityRequest<AdminProjectSoundIdentityDetailDTO>(
    `/admin/projects/${encodeURIComponent(projectId)}/sound-identity`
  );
}

export function saveAdminSoundIdentity(
  projectId: string,
  payload: UpsertSoundIdentityPayload
): Promise<SoundIdentityDTO> {
  return soundIdentityRequest<SoundIdentityDTO>(
    `/admin/projects/${encodeURIComponent(projectId)}/sound-identity`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export function deleteAdminSoundIdentity(projectId: string): Promise<void> {
  return soundIdentityRequest<void>(
    `/admin/projects/${encodeURIComponent(projectId)}/sound-identity`,
    {method: 'DELETE'}
  );
}

export function fetchAdminSoundGenres(): Promise<SoundGenreDTO[]> {
  return soundIdentityRequest<SoundGenreDTO[]>('/admin/sound-genres');
}

export function createAdminSoundGenre(payload: CreateSoundGenrePayload): Promise<SoundGenreDTO> {
  return soundIdentityRequest<SoundGenreDTO>('/admin/sound-genres', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminSoundGenre(
  id: string,
  payload: UpdateSoundGenrePayload
): Promise<SoundGenreDTO> {
  return soundIdentityRequest<SoundGenreDTO>(`/admin/sound-genres/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteAdminSoundGenre(id: string, force = false): Promise<void> {
  const qs = force ? '?force=true' : '';
  return soundIdentityRequest<void>(`/admin/sound-genres/${encodeURIComponent(id)}${qs}`, {
    method: 'DELETE',
  });
}
