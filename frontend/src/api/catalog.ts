import {clientEnv} from '../config/env';
import type {
  CatalogProjectSummaryDTO,
  CreatePublicationPayload,
  CreateRecordingPayload,
  CreateReleasePayload,
  CreateTrackPayload,
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  IntegratedPublishPayload,
  IntegratedPublishResultDTO,
  LinkReleaseRecordingPayload,
  PublicImageLibraryItemDTO,
  RecordingAudioAnalysisDTO,
  RecordingAudioMetaDTO,
  RecordingDTO,
  ReleaseDTO,
  SmartlinkExtractionResultDTO,
  SmartlinkImportPayload,
  SmartlinkImportResultDTO,
  StagedAudioResultDTO,
  StagedCoverDTO,
  TrackAudioVisibilityStatusDTO,
  TrackDTO,
  TrackFilterParams,
  UpdatePublicationPayload,
  UpdateRecordingPayload,
  UpdateReleasePayload,
  UpdateTrackPayload,
  UploadLimitsDTO,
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

export function fetchCatalogRecordingById(id: string): Promise<RecordingDTO> {
  return catalogRequest<RecordingDTO>(`/recordings/${encodeURIComponent(id)}`);
}

export function fetchTrackAudioVisibility(
  trackId: string
): Promise<TrackAudioVisibilityStatusDTO> {
  return catalogRequest<TrackAudioVisibilityStatusDTO>(
    `/tracks/${encodeURIComponent(trackId)}/audio-visibility`
  );
}

export function syncTrackAudioVisibility(trackId: string): Promise<{
  movedCount: number;
  status: TrackAudioVisibilityStatusDTO;
}> {
  return catalogRequest(`/tracks/${encodeURIComponent(trackId)}/audio-visibility/sync`, {
    method: 'POST',
  });
}

export function createCatalogRecording(payload: CreateRecordingPayload): Promise<RecordingDTO> {
  return catalogRequest<RecordingDTO>('/recordings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCatalogRecording(
  id: string,
  payload: UpdateRecordingPayload
): Promise<RecordingDTO> {
  return catalogRequest<RecordingDTO>(`/recordings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteCatalogRecording(id: string): Promise<void> {
  return catalogRequest<void>(`/recordings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchUploadLimits(): Promise<UploadLimitsDTO> {
  return catalogRequest<UploadLimitsDTO>('/upload-limits');
}

export function fetchRecordingAudioMeta(
  recordingId: string
): Promise<RecordingAudioMetaDTO | null> {
  return catalogRequest<RecordingAudioMetaDTO | null>(
    `/recordings/${encodeURIComponent(recordingId)}/audio/meta`
  );
}

export function getRecordingAudioStreamUrl(recordingId: string, cacheBust?: string): string {
  const base = `${clientEnv.apiBaseUrl}/catalog/recordings/${encodeURIComponent(recordingId)}/audio`;
  return cacheBust ? `${base}?v=${encodeURIComponent(cacheBust)}` : base;
}

export function deleteRecordingAudio(recordingId: string): Promise<void> {
  return catalogRequest<void>(`/recordings/${encodeURIComponent(recordingId)}/audio`, {
    method: 'DELETE',
  });
}

export function uploadRecordingAudio(
  recordingId: string,
  file: File,
  options: {
    overwrite?: boolean;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{recording: RecordingDTO; audioAsset: RecordingAudioMetaDTO}> {
  const url = `${clientEnv.apiBaseUrl}/catalog/recordings/${encodeURIComponent(recordingId)}/audio`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    if (options.overwrite) {
      xhr.setRequestHeader('X-Overwrite', 'true');
    }

    const onAbort = () => {
      xhr.abort();
      reject(new ApiClientError(0, 'UPLOAD_ABORTED', 'Envio cancelado pelo usuário.'));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, {once: true});
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        options.onProgress(percent);
      }
    };

    xhr.onerror = () => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(
        new ApiClientError(
          0,
          'NETWORK_ERROR',
          'Falha de rede durante o envio do arquivo de áudio. Tente novamente.'
        )
      );
    };

    xhr.onload = () => {
      options.signal?.removeEventListener('abort', onAbort);
      let parsedBody: {
        data?: {recording: RecordingDTO; audioAsset: RecordingAudioMetaDTO};
        error?: {code?: string; message?: string; details?: unknown};
      } | null = null;

      try {
        parsedBody = JSON.parse(xhr.responseText);
      } catch {
        parsedBody = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsedBody?.data) {
        options.onProgress?.(100);
        resolve(parsedBody.data);
        return;
      }

      reject(
        new ApiClientError(
          xhr.status,
          parsedBody?.error?.code ?? 'UPLOAD_FAILED',
          parsedBody?.error?.message ?? 'Não foi possível enviar o arquivo de áudio.',
          parsedBody?.error?.details
        )
      );
    };

    xhr.send(file);
  });
}

export function fetchCatalogReleases(params: {projectId?: string} = {}): Promise<ReleaseDTO[]> {
  const qs = params.projectId ? `?projectId=${encodeURIComponent(params.projectId)}` : '';
  return catalogRequest<ReleaseDTO[]>(`/releases${qs}`);
}

export function fetchCatalogReleaseById(id: string): Promise<ReleaseDTO> {
  return catalogRequest<ReleaseDTO>(`/releases/${encodeURIComponent(id)}`);
}

export function createCatalogRelease(payload: CreateReleasePayload): Promise<ReleaseDTO> {
  return catalogRequest<ReleaseDTO>('/releases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCatalogRelease(
  id: string,
  payload: UpdateReleasePayload
): Promise<ReleaseDTO> {
  return catalogRequest<ReleaseDTO>(`/releases/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteCatalogRelease(id: string): Promise<void> {
  return catalogRequest<void>(`/releases/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function linkReleaseRecording(
  releaseId: string,
  payload: LinkReleaseRecordingPayload
): Promise<{
  id: string;
  releaseId: string;
  recordingId: string;
  discNumber: number;
  trackNumber: number;
}> {
  return catalogRequest(`/releases/${encodeURIComponent(releaseId)}/recordings`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function unlinkReleaseRecording(releaseId: string, recordingId: string): Promise<void> {
  return catalogRequest<void>(
    `/releases/${encodeURIComponent(releaseId)}/recordings/${encodeURIComponent(recordingId)}`,
    {method: 'DELETE'}
  );
}

export function fetchCatalogPublications(params?: {
  trackId?: string;
  recordingId?: string;
  releaseId?: string;
}): Promise<ExternalPublicationDTO[]> {
  const qs = new URLSearchParams();
  if (params?.trackId) qs.set('trackId', params.trackId);
  if (params?.recordingId) qs.set('recordingId', params.recordingId);
  if (params?.releaseId) qs.set('releaseId', params.releaseId);
  const query = qs.toString();
  return catalogRequest<ExternalPublicationDTO[]>(`/publications${query ? `?${query}` : ''}`);
}

export function createCatalogPublication(
  payload: CreatePublicationPayload
): Promise<ExternalPublicationDTO> {
  return catalogRequest<ExternalPublicationDTO>('/publications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCatalogPublication(
  id: string,
  payload: UpdatePublicationPayload
): Promise<ExternalPublicationDTO> {
  return catalogRequest<ExternalPublicationDTO>(`/publications/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteCatalogPublication(id: string): Promise<void> {
  return catalogRequest<void>(`/publications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function extractReleaseSmartlink(
  releaseId: string,
  url?: string | null
): Promise<SmartlinkExtractionResultDTO> {
  return catalogRequest<SmartlinkExtractionResultDTO>(
    `/releases/${encodeURIComponent(releaseId)}/smartlink/extract`,
    {
      method: 'POST',
      body: JSON.stringify(url ? {url} : {}),
    }
  );
}

export function importReleaseSmartlinkPublications(
  releaseId: string,
  payload: SmartlinkImportPayload
): Promise<SmartlinkImportResultDTO> {
  return catalogRequest<SmartlinkImportResultDTO>(
    `/releases/${encodeURIComponent(releaseId)}/smartlink/import`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

// --- Biblioteca de Imagens Públicas ---
export function fetchLibraryImages(projectId?: string): Promise<PublicImageLibraryItemDTO[]> {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return catalogRequest<PublicImageLibraryItemDTO[]>(`/media/images${qs}`);
}

// --- Fluxo integrado: Staging temporário e publicação atômica ---
export function stageWizardAudio(
  file: File,
  options: {
    projectId?: string;
    accessLevel?: 'PUBLIC' | 'DJ_ONLY' | 'RESTRICTED';
    allowLocalPlayback?: boolean;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<StagedAudioResultDTO> {
  const qs = new URLSearchParams();
  if (options.projectId) qs.set('projectId', options.projectId);
  if (options.accessLevel) qs.set('accessLevel', options.accessLevel);
  if (options.allowLocalPlayback) qs.set('allowLocalPlayback', 'true');
  const query = qs.toString();
  const url = `${clientEnv.apiBaseUrl}/catalog/wizard/stage-audio${query ? `?${query}` : ''}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

    const onAbort = () => {
      xhr.abort();
      reject(new ApiClientError(0, 'UPLOAD_ABORTED', 'Envio cancelado pelo usuário.'));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, {once: true});
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        options.onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onerror = () => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(
        new ApiClientError(
          0,
          'NETWORK_ERROR',
          'Falha de rede durante o envio do arquivo de áudio. Tente novamente.'
        )
      );
    };

    xhr.onload = () => {
      options.signal?.removeEventListener('abort', onAbort);
      let parsedBody: {
        data?: StagedAudioResultDTO;
        error?: {code?: string; message?: string; details?: unknown};
      } | null = null;
      try {
        parsedBody = JSON.parse(xhr.responseText);
      } catch {
        parsedBody = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && parsedBody?.data) {
        options.onProgress?.(100);
        resolve(parsedBody.data);
        return;
      }
      reject(
        new ApiClientError(
          xhr.status,
          parsedBody?.error?.code ?? 'UPLOAD_FAILED',
          parsedBody?.error?.message ?? 'Não foi possível analisar o arquivo de áudio.',
          parsedBody?.error?.details
        )
      );
    };

    xhr.send(file);
  });
}

export async function stageWizardCover(file: File): Promise<StagedCoverDTO> {
  const url = `${clientEnv.apiBaseUrl}/catalog/wizard/stage-cover`;
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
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
      errorBody?.error?.code ?? 'COVER_UPLOAD_FAILED',
      errorBody?.error?.message ?? 'Não foi possível enviar a imagem de capa.',
      errorBody?.error?.details
    );
  }
  const payload = (await response.json()) as {data: StagedCoverDTO};
  return payload.data;
}

export function discardStagedAsset(stagingId: string): Promise<void> {
  return catalogRequest<void>(`/wizard/staging/${encodeURIComponent(stagingId)}`, {
    method: 'DELETE',
  });
}

export function publishIntegratedTrack(
  payload: IntegratedPublishPayload
): Promise<IntegratedPublishResultDTO> {
  return catalogRequest<IntegratedPublishResultDTO>('/wizard/publish', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- Análise de áudio armazenado, duração e capa ---
export function analyzeRecordingAudio(
  recordingId: string,
  stageCover = true
): Promise<RecordingAudioAnalysisDTO> {
  const qs = stageCover ? '?stageCover=true' : '';
  return catalogRequest<RecordingAudioAnalysisDTO>(
    `/recordings/${encodeURIComponent(recordingId)}/analyze${qs}`
  );
}

export function applyRecordingDuration(
  recordingId: string,
  options: {
    onlyIfNull?: boolean;
    applyToTrack?: boolean;
    applyToRecording?: boolean;
    applyToMediaAsset?: boolean;
  } = {}
): Promise<{
  detectedDurationSeconds: number;
  updatedTrack: boolean;
  updatedRecording: boolean;
  updatedMediaAsset: boolean;
  track: TrackDTO;
  recording: RecordingDTO;
  audioAsset: RecordingAudioMetaDTO;
}> {
  return catalogRequest(`/recordings/${encodeURIComponent(recordingId)}/apply-duration`, {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

export function extractRecordingCover(
  recordingId: string,
  options: {releaseId?: string; overwrite?: boolean} = {}
): Promise<{
  coverAsset: RecordingAudioMetaDTO & {publicUrl: string | null};
  release: ReleaseDTO | null;
}> {
  return catalogRequest(`/recordings/${encodeURIComponent(recordingId)}/extract-cover`, {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

export async function uploadReleaseCover(
  releaseId: string,
  file: File,
  overwrite = false
): Promise<{
  coverAsset: RecordingAudioMetaDTO & {publicUrl: string | null};
  release: ReleaseDTO;
}> {
  const url = `${clientEnv.apiBaseUrl}/catalog/releases/${encodeURIComponent(releaseId)}/cover`;
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      ...(overwrite ? {'X-Overwrite': 'true'} : {}),
    },
    body: file,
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
      errorBody?.error?.code ?? 'COVER_UPLOAD_FAILED',
      errorBody?.error?.message ?? 'Não foi possível enviar a capa do lançamento.',
      errorBody?.error?.details
    );
  }
  const payload = (await response.json()) as {
    data: {
      coverAsset: RecordingAudioMetaDTO & {publicUrl: string | null};
      release: ReleaseDTO;
    };
  };
  return payload.data;
}
