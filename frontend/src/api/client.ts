import {clientEnv} from '../config/env';
import type {
  CreateDjAccessRequestPayload,
  DjAccessRequestResponse,
  PublicCollectiveDTO,
  PublicProjectCardDTO,
  PublicProjectDetailDTO,
} from '../types/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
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

  const payload = (await response.json()) as {data: T};
  return payload.data;
}

export function fetchCollective(): Promise<PublicCollectiveDTO> {
  return requestJson<PublicCollectiveDTO>('/collective');
}

export function fetchProjects(): Promise<PublicProjectCardDTO[]> {
  return requestJson<PublicProjectCardDTO[]>('/projects');
}

export function fetchProjectBySlug(slug: string): Promise<PublicProjectDetailDTO> {
  return requestJson<PublicProjectDetailDTO>(`/projects/${encodeURIComponent(slug)}`);
}

export function submitDjAccessRequest(
  payload: CreateDjAccessRequestPayload
): Promise<DjAccessRequestResponse> {
  return requestJson<DjAccessRequestResponse>('/dj-network/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
