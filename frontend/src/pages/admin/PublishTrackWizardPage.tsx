import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Disc3,
  FileAudio,
  Image as ImageIcon,
  Loader2,
  Music2,
  Sparkles,
  Trash2,
  UploadCloud,
  Waves,
  X,
} from 'lucide-react';
import {
  discardStagedAsset,
  fetchCatalogProjects,
  fetchCatalogRecordings,
  fetchCatalogReleases,
  fetchCatalogTrackById,
  fetchUploadLimits,
  fetchVersionTypes,
  formatApiErrorDetails,
  publishIntegratedTrack,
  searchPrimaryTracks,
  stageWizardAudio,
  stageWizardCover,
} from '../../api/catalog';
import {AdminShell} from '../../components/admin/AdminShell';
import {CoverPicker, type CoverSelectionValue} from '../../components/admin/CoverPicker';
import type {
  CatalogProjectSummaryDTO,
  ContentAccessLevel,
  IntegratedPublishPayload,
  PublicImageLibraryItemDTO,
  RecordingDTO,
  RecordingStatus,
  ReleaseDTO,
  ReleaseStatus,
  ReleaseType,
  StagedAudioResultDTO,
  TrackDTO,
  TrackStatus,
  TrackType,
  UploadLimitsDTO,
  VersionTypeDTO,
} from '../../types/catalog';

interface PublishTrackWizardProps {
  currentPath: string;
  prefill?: {
    projectId?: string;
    trackId?: string;
    parentTrackId?: string;
    trackType?: TrackType;
  };
  onComplete: (trackId: string, message: string) => void;
  onNavigate: (path: string) => void;
}

type StepKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

const STEPS: Array<{key: StepKey; short: string; title: string; Icon: typeof Music2}> = [
  {key: 'A', short: 'Identificação', title: 'Identificação da música', Icon: Music2},
  {key: 'B', short: 'Áudio', title: 'Arquivo de áudio e metadados', Icon: FileAudio},
  {key: 'C', short: 'Gravação', title: 'Gravação (fonograma) e ISRC', Icon: Disc3},
  {key: 'D', short: 'Capa', title: 'Capa do lançamento', Icon: ImageIcon},
  {key: 'E', short: 'Lançamento', title: 'Lançamento e distribuição', Icon: Waves},
  {key: 'F', short: 'Revisão', title: 'Revisão e confirmação', Icon: CheckCircle2},
];

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Não detectada';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')} (${seconds}s)`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PublishTrackWizardPage({
  currentPath,
  prefill,
  onComplete,
  onNavigate,
}: PublishTrackWizardProps) {
  const [step, setStep] = useState<StepKey>('A');
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Dados auxiliares carregados do backend
  const [projects, setProjects] = useState<CatalogProjectSummaryDTO[]>([]);
  const [versionTypes, setVersionTypes] = useState<VersionTypeDTO[]>([]);
  const [uploadLimits, setUploadLimits] = useState<UploadLimitsDTO | null>(null);
  const [primaryTracks, setPrimaryTracks] = useState<TrackDTO[]>([]);
  const [allRecordings, setAllRecordings] = useState<RecordingDTO[]>([]);
  const [projectReleases, setProjectReleases] = useState<ReleaseDTO[]>([]);
  const [existingTrack, setExistingTrack] = useState<TrackDTO | null>(null);

  // Etapa A — Identificação
  const [trackMode, setTrackMode] = useState<'create' | 'existing'>(
    prefill?.trackId ? 'existing' : 'create'
  );
  const [projectId, setProjectId] = useState(prefill?.projectId ?? '');
  const [trackType, setTrackType] = useState<TrackType>(prefill?.trackType ?? 'PRIMARY');
  const [parentTrackId, setParentTrackId] = useState(prefill?.parentTrackId ?? '');
  const [title, setTitle] = useState('');
  const [versionTypeId, setVersionTypeId] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [description, setDescription] = useState('');
  const [trackStatus, setTrackStatus] = useState<TrackStatus>('DRAFT');
  const [accessLevel, setAccessLevel] = useState<ContentAccessLevel>('PUBLIC');
  const [allowLocalPlayback, setAllowLocalPlayback] = useState(true);
  const [allowDownload, setAllowDownload] = useState(false);

  // Etapa B — Áudio (staging)
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [stagedAudio, setStagedAudio] = useState<StagedAudioResultDTO | null>(null);
  const [overwriteAudio, setOverwriteAudio] = useState(false);

  // Etapa C — Gravação e ISRC
  const [recordingMode, setRecordingMode] = useState<'create' | 'existing' | 'skip'>('create');
  const [selectedExistingRecordingId, setSelectedExistingRecordingId] = useState('');
  const [recordingTitle, setRecordingTitle] = useState('');
  const [recordingTitleTouched, setRecordingTitleTouched] = useState(false);
  const [isrc, setIsrc] = useState('');
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('MASTERED');
  const [recordedAt, setRecordedAt] = useState('');
  const [recordingNotes, setRecordingNotes] = useState('');

  // Etapa D — Capa do lançamento
  const [coverValue, setCoverValue] = useState<CoverSelectionValue | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [manualCoverStagingId, setManualCoverStagingId] = useState<string | null>(null);

  // Etapa E — Lançamento
  const [releaseMode, setReleaseMode] = useState<'create' | 'existing' | 'skip'>('create');
  const [selectedExistingReleaseId, setSelectedExistingReleaseId] = useState('');
  const [replaceExistingReleaseCover, setReplaceExistingReleaseCover] = useState(true);
  const [releaseTitle, setReleaseTitle] = useState('');
  const [releaseTitleTouched, setReleaseTitleTouched] = useState(false);
  const [releaseType, setReleaseType] = useState<ReleaseType>('SINGLE');
  const [releaseStatus, setReleaseStatus] = useState<ReleaseStatus>('RELEASED');
  const [releaseDate, setReleaseDate] = useState('');
  const [showCountdown, setShowCountdown] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [upc, setUpc] = useState('');
  const [catalogNumber, setCatalogNumber] = useState('');
  const [distributorName, setDistributorName] = useState('');
  const [releaseDescription, setReleaseDescription] = useState('');
  const [presaveUrl, setPresaveUrl] = useState('');
  const [smartlinkUrl, setSmartlinkUrl] = useState('');
  const [discNumber, setDiscNumber] = useState(1);
  const [trackNumber, setTrackNumber] = useState(1);
  const [extraRecordingIds, setExtraRecordingIds] = useState<string[]>([]);

  // Campos editáveis quando gravando/editando uma gravação existente
  const [existingRecTitle, setExistingRecTitle] = useState('');
  const [existingRecIsrc, setExistingRecIsrc] = useState('');
  const [existingRecStatus, setExistingRecStatus] = useState<RecordingStatus>('DRAFT');
  const [existingRecRecordedAt, setExistingRecRecordedAt] = useState('');
  const [existingRecNotes, setExistingRecNotes] = useState('');
  const [existingRecBaseline, setExistingRecBaseline] = useState<{
    id: string;
    title: string;
    isrc: string;
    status: RecordingStatus;
    recordedAt: string;
    notes: string;
  } | null>(null);

  // Campos editáveis quando selecionando um lançamento existente
  const [existingRelTitle, setExistingRelTitle] = useState('');
  const [existingRelType, setExistingRelType] = useState<ReleaseType>('SINGLE');
  const [existingRelStatus, setExistingRelStatus] = useState<ReleaseStatus>('DRAFT');
  const [existingRelDate, setExistingRelDate] = useState('');
  const [existingRelFeatured, setExistingRelFeatured] = useState(false);
  const [existingRelCountdown, setExistingRelCountdown] = useState(false);
  const [existingRelUpc, setExistingRelUpc] = useState('');
  const [existingRelCatalogNumber, setExistingRelCatalogNumber] = useState('');
  const [existingRelDistributor, setExistingRelDistributor] = useState('');
  const [existingRelDescription, setExistingRelDescription] = useState('');
  const [existingRelPresaveUrl, setExistingRelPresaveUrl] = useState('');
  const [existingRelSmartlinkUrl, setExistingRelSmartlinkUrl] = useState('');
  const [existingRelBaseline, setExistingRelBaseline] = useState<{
    id: string;
    title: string;
    releaseType: ReleaseType;
    status: ReleaseStatus;
    releaseDate: string;
    isFeatured: boolean;
    showCountdown: boolean;
    upc: string;
    catalogNumber: string;
    distributorName: string;
    description: string;
    presaveUrl: string;
    smartlinkUrl: string;
  } | null>(null);
  const releaseAutoSelectedRef = useRef(false);

  // Rastreia se o wizard finalizou para não apagar arquivos já consumidos no unmount
  const completedRef = useRef(false);
  const activeAudioStagingRef = useRef<string | null>(null);
  const activeManualCoverStagingRef = useRef<string | null>(null);

  useEffect(() => {
    activeAudioStagingRef.current = stagedAudio?.stagingId ?? null;
  }, [stagedAudio]);

  useEffect(() => {
    activeManualCoverStagingRef.current = manualCoverStagingId;
  }, [manualCoverStagingId]);

  // Limpa staging temporário caso o usuário saia do wizard sem finalizar
  useEffect(() => {
    return () => {
      if (completedRef.current) return;
      if (activeAudioStagingRef.current) {
        void discardStagedAsset(activeAudioStagingRef.current).catch(() => undefined);
      }
      if (activeManualCoverStagingRef.current) {
        void discardStagedAsset(activeManualCoverStagingRef.current).catch(() => undefined);
      }
    };
  }, []);

  // Carregamento inicial
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingInit(true);
      setInitError(null);
      try {
        const [projList, vtList, limits, recs] = await Promise.all([
          fetchCatalogProjects(),
          fetchVersionTypes(true),
          fetchUploadLimits().catch(() => null),
          fetchCatalogRecordings().catch(() => []),
        ]);
        if (cancelled) return;
        setProjects(projList);
        setVersionTypes(vtList);
        setUploadLimits(limits);
        setAllRecordings(recs);

        if (prefill?.trackId) {
          const loadedTrack = await fetchCatalogTrackById(prefill.trackId, false);
          if (cancelled) return;
          setExistingTrack(loadedTrack);
          setTrackMode('existing');
          setProjectId(loadedTrack.projectId);
          setTrackType(loadedTrack.trackType);
          setTitle(loadedTrack.title);
          setVersionLabel(loadedTrack.versionLabel ?? '');
          setDescription(loadedTrack.description ?? '');
          setTrackStatus(loadedTrack.status);
          setAccessLevel(loadedTrack.accessLevel);
          setAllowLocalPlayback(loadedTrack.allowLocalPlayback);
          setAllowDownload(loadedTrack.allowDownload);
          if (loadedTrack.recordings.length === 1) {
            setRecordingMode('existing');
            setSelectedExistingRecordingId(loadedTrack.recordings[0].id);
          } else if (loadedTrack.recordings.length > 1) {
            // Não pré-seleciona automaticamente quando existem múltiplas gravações
            setRecordingMode('existing');
            setSelectedExistingRecordingId('');
          }
        } else if (prefill?.projectId) {
          setProjectId(prefill.projectId);
        } else if (projList.length > 0) {
          setProjectId((prev) => prev || projList[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setInitError(formatApiErrorDetails(err));
        }
      } finally {
        if (!cancelled) {
          setLoadingInit(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [prefill?.projectId, prefill?.trackId]);

  // Carrega músicas principais e lançamentos do projeto selecionado
  useEffect(() => {
    if (!projectId) {
      setPrimaryTracks([]);
      setProjectReleases([]);
      return;
    }
    let cancelled = false;
    const loadProjectData = async () => {
      try {
        const [primaries, releases] = await Promise.all([
          searchPrimaryTracks({projectId}),
          fetchCatalogReleases({projectId}),
        ]);
        if (cancelled) return;
        setPrimaryTracks(primaries);
        setProjectReleases(releases);
      } catch {
        // Silencioso; não bloqueia o fluxo principal
      }
    };
    void loadProjectData();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Pré-preenche título da gravação e do lançamento quando ainda não editados manualmente
  useEffect(() => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    if (!recordingTitleTouched) {
      const suffix = versionLabel.trim() ? versionLabel.trim() : 'Master';
      setRecordingTitle(`${cleanTitle} — ${suffix}`);
    }
    if (!releaseTitleTouched && releaseType === 'SINGLE') {
      setReleaseTitle(cleanTitle);
    }
  }, [title, versionLabel, recordingTitleTouched, releaseTitleTouched, releaseType]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId]
  );

  const selectedExistingRecording = useMemo(
    () =>
      existingTrack?.recordings.find((r) => r.id === selectedExistingRecordingId) ??
      allRecordings.find((r) => r.id === selectedExistingRecordingId) ??
      null,
    [existingTrack, allRecordings, selectedExistingRecordingId]
  );

  const selectedExistingRelease = useMemo(
    () => projectReleases.find((r) => r.id === selectedExistingReleaseId) ?? null,
    [projectReleases, selectedExistingReleaseId]
  );

  // Quando uma música existente já possui exatamente 1 lançamento vinculado, seleciona-o explicitamente.
  useEffect(() => {
    if (releaseAutoSelectedRef.current || !existingTrack || projectReleases.length === 0) return;
    const linkedIds = Array.from(
      new Set(existingTrack.recordings.flatMap((r) => r.releaseLinks.map((l) => l.releaseId)))
    ).filter((rid) => projectReleases.some((pr) => pr.id === rid));
    releaseAutoSelectedRef.current = true;
    if (linkedIds.length === 1) {
      setReleaseMode('existing');
      setSelectedExistingReleaseId(linkedIds[0]);
    } else if (linkedIds.length > 1) {
      setReleaseMode('existing');
      setSelectedExistingReleaseId('');
    }
  }, [existingTrack, projectReleases]);

  // Sincroniza campos editáveis sempre que a gravação existente selecionada mudar
  useEffect(() => {
    if (!selectedExistingRecording) {
      setExistingRecBaseline(null);
      return;
    }
    if (existingRecBaseline?.id === selectedExistingRecording.id) return;
    const snap = {
      id: selectedExistingRecording.id,
      title: selectedExistingRecording.title,
      isrc: selectedExistingRecording.isrc ?? '',
      status: selectedExistingRecording.status,
      recordedAt: selectedExistingRecording.recordedAt
        ? selectedExistingRecording.recordedAt.slice(0, 10)
        : '',
      notes: selectedExistingRecording.notes ?? '',
    };
    setExistingRecBaseline(snap);
    setExistingRecTitle(snap.title);
    setExistingRecIsrc(snap.isrc);
    setExistingRecStatus(snap.status);
    setExistingRecRecordedAt(snap.recordedAt);
    setExistingRecNotes(snap.notes);
  }, [selectedExistingRecording, existingRecBaseline?.id]);

  // Sincroniza campos editáveis sempre que o lançamento existente selecionado mudar
  useEffect(() => {
    if (!selectedExistingRelease) {
      setExistingRelBaseline(null);
      return;
    }
    if (existingRelBaseline?.id === selectedExistingRelease.id) return;
    const snap = {
      id: selectedExistingRelease.id,
      title: selectedExistingRelease.title,
      releaseType: selectedExistingRelease.releaseType ?? 'SINGLE',
      status: selectedExistingRelease.status,
      releaseDate: selectedExistingRelease.releaseDate
        ? selectedExistingRelease.releaseDate.slice(0, 10)
        : '',
      isFeatured: selectedExistingRelease.isFeatured,
      showCountdown: selectedExistingRelease.showCountdown,
      upc: selectedExistingRelease.upc ?? '',
      catalogNumber: selectedExistingRelease.catalogNumber ?? '',
      distributorName: selectedExistingRelease.distributorName ?? '',
      description: selectedExistingRelease.description ?? '',
      presaveUrl: selectedExistingRelease.presaveUrl ?? '',
      smartlinkUrl: selectedExistingRelease.smartlinkUrl ?? '',
    };
    setExistingRelBaseline(snap);
    setExistingRelTitle(snap.title);
    setExistingRelType(snap.releaseType);
    setExistingRelStatus(snap.status);
    setExistingRelDate(snap.releaseDate);
    setExistingRelFeatured(snap.isFeatured);
    setExistingRelCountdown(snap.showCountdown);
    setExistingRelUpc(snap.upc);
    setExistingRelCatalogNumber(snap.catalogNumber);
    setExistingRelDistributor(snap.distributorName);
    setExistingRelDescription(snap.description);
    setExistingRelPresaveUrl(snap.presaveUrl);
    setExistingRelSmartlinkUrl(snap.smartlinkUrl);
  }, [selectedExistingRelease, existingRelBaseline?.id]);

  const effectiveDurationSeconds =
    stagedAudio?.metadata.durationSeconds ??
    selectedExistingRecording?.durationSeconds ??
    existingTrack?.durationSeconds ??
    null;

  const isPubliclyVisibleResult = useMemo(() => {
    const tStatus = trackStatus;
    const tAccess = accessLevel;
    const hasRec = recordingMode !== 'skip';
    const relStatus =
      releaseMode === 'create'
        ? releaseStatus
        : releaseMode === 'existing'
          ? existingRelBaseline?.id === selectedExistingReleaseId
            ? existingRelStatus
            : selectedExistingRelease?.status
          : null;
    return tStatus === 'PUBLISHED' && tAccess === 'PUBLIC' && hasRec && relStatus === 'RELEASED';
  }, [
    trackStatus,
    accessLevel,
    recordingMode,
    releaseMode,
    releaseStatus,
    existingRelBaseline?.id,
    selectedExistingReleaseId,
    existingRelStatus,
    selectedExistingRelease,
  ]);

  // --- Handlers Etapa B: Upload de áudio para staging ---
  const handleAudioFile = async (file: File) => {
    setAudioError(null);
    setOverwriteAudio(false);

    if (uploadLimits && file.size > uploadLimits.maxUploadSizeBytes) {
      setAudioError(
        `O arquivo (${formatFileSize(file.size)}) excede o limite de ${uploadLimits.maxUploadSizeMb} MB configurado no servidor.`
      );
      return;
    }

    // Descarta staging anterior se houver
    if (stagedAudio) {
      const prevId = stagedAudio.stagingId;
      // Se a capa atual veio do áudio anterior, limpa também
      if (coverValue?.origin === 'embedded') {
        setCoverValue(null);
      }
      setStagedAudio(null);
      void discardStagedAsset(prevId).catch(() => undefined);
    }

    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    setAudioUploading(true);
    setAudioProgress(0);
    try {
      const result = await stageWizardAudio(file, {
        projectId: projectId || undefined,
        accessLevel,
        allowLocalPlayback,
        onProgress: setAudioProgress,
        signal: controller.signal,
      });
      setStagedAudio(result);
    } catch (err) {
      setAudioError(formatApiErrorDetails(err));
    } finally {
      setAudioUploading(false);
    }
  };

  const handleRemoveStagedAudio = async () => {
    if (!stagedAudio) return;
    const idToRemove = stagedAudio.stagingId;
    if (coverValue?.origin === 'embedded') {
      setCoverValue(null);
    }
    setStagedAudio(null);
    setOverwriteAudio(false);
    await discardStagedAsset(idToRemove).catch(() => undefined);
  };

  // --- Handlers Etapa D: Capa do lançamento ---
  const handleUseEmbeddedCover = () => {
    if (!stagedAudio?.embeddedCover) return;
    if (manualCoverStagingId) {
      void discardStagedAsset(manualCoverStagingId).catch(() => undefined);
      setManualCoverStagingId(null);
    }
    setCoverError(null);
    setCoverValue({
      origin: 'embedded',
      previewUrl: stagedAudio.embeddedCover.previewUrl,
      label: `${stagedAudio.embeddedCover.originalName} (${stagedAudio.originalName})`,
      width: stagedAudio.embeddedCover.width,
      height: stagedAudio.embeddedCover.height,
      sizeBytes: stagedAudio.embeddedCover.sizeBytes,
      stagingId: stagedAudio.embeddedCover.stagingId,
    });
  };

  const handleUploadCoverFile = async (file: File) => {
    setCoverError(null);
    setCoverUploading(true);
    try {
      const staged = await stageWizardCover(file);
      if (manualCoverStagingId) {
        void discardStagedAsset(manualCoverStagingId).catch(() => undefined);
      }
      setManualCoverStagingId(staged.stagingId);
      setCoverValue({
        origin: 'upload',
        previewUrl: staged.previewUrl,
        label: staged.originalName,
        width: staged.width,
        height: staged.height,
        sizeBytes: staged.sizeBytes,
        stagingId: staged.stagingId,
      });
    } catch (err) {
      setCoverError(formatApiErrorDetails(err));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleSelectLibraryCover = (item: PublicImageLibraryItemDTO) => {
    setCoverError(null);
    if (manualCoverStagingId) {
      void discardStagedAsset(manualCoverStagingId).catch(() => undefined);
      setManualCoverStagingId(null);
    }
    setCoverValue({
      origin: 'library',
      previewUrl: item.publicUrl,
      label: item.originalName,
      width: item.width,
      height: item.height,
      sizeBytes: item.sizeBytes,
      mediaAssetId: item.id,
    });
  };

  const handleRemoveCover = () => {
    if (manualCoverStagingId) {
      void discardStagedAsset(manualCoverStagingId).catch(() => undefined);
      setManualCoverStagingId(null);
    }
    setCoverValue(null);
    setCoverError(null);
  };

  // --- Validação leve por etapa ao avançar ---
  const validateStep = (targetStep: StepKey): string | null => {
    if (targetStep === 'A' && trackMode === 'existing') {
      if (!title.trim()) return 'Informe o título da música ou versão.';
    }
    if (targetStep === 'A' && trackMode === 'create') {
      if (!projectId) return 'Selecione o projeto musical.';
      if (!title.trim()) return 'Informe o título da música ou versão.';
      if (trackType === 'DERIVED' && !parentTrackId) {
        return 'Selecione a música principal de origem para esta versão derivada.';
      }
    }
    if (targetStep === 'B') {
      if (stagedAudio?.destinationConflict?.exists && !overwriteAudio) {
        return `Já existe o arquivo "${stagedAudio.destinationConflict.fileName}" no destino. Marque a confirmação de substituição ou envie outro arquivo.`;
      }
    }
    if (targetStep === 'C') {
      if (stagedAudio && recordingMode === 'skip') {
        return 'Como você enviou um arquivo de áudio na Etapa B, crie ou selecione uma gravação para vinculá-lo.';
      }
      if (recordingMode === 'create' && !recordingTitle.trim()) {
        return 'Informe o título da gravação (fonograma).';
      }
      if (recordingMode === 'existing' && !selectedExistingRecordingId) {
        return 'Selecione a gravação existente que deseja utilizar.';
      }
    }
    if (targetStep === 'E') {
      if (releaseMode === 'create' && !releaseTitle.trim()) {
        return 'Informe o título do lançamento.';
      }
      if (releaseMode === 'existing' && !selectedExistingReleaseId) {
        return 'Selecione o lançamento existente que deseja vincular.';
      }
    }
    return null;
  };

  const currentIdx = STEPS.findIndex((s) => s.key === step);

  const goNext = () => {
    const err = validateStep(step);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    if (currentIdx < STEPS.length - 1) {
      setStep(STEPS[currentIdx + 1].key);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  };

  const goBack = () => {
    setStepError(null);
    if (currentIdx > 0) {
      setStep(STEPS[currentIdx - 1].key);
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  };

  const jumpToStep = (target: StepKey) => {
    setStepError(null);
    setStep(target);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const toggleExtraRecording = (recId: string) => {
    setExtraRecordingIds((prev) =>
      prev.includes(recId) ? prev.filter((id) => id !== recId) : [...prev, recId]
    );
  };

  // --- Submissão final atômica ---
  const handleSubmit = async () => {
    for (const s of ['A', 'B', 'C', 'E'] as StepKey[]) {
      const err = validateStep(s);
      if (err) {
        setStep(s);
        setStepError(err);
        return;
      }
    }

    setSubmitting(true);
    setStepError(null);

    const buildExistingTrackPayload = () => {
      const base: Extract<IntegratedPublishPayload['track'], {mode: 'existing'}> = {
        mode: 'existing',
        trackId: existingTrack!.id,
      };
      const trimmedTitle = title.trim();
      if (trimmedTitle !== existingTrack!.title) {
        base.title = trimmedTitle;
      }
      const trimmedDescription = description.trim();
      const baselineDescription = (existingTrack!.description ?? '').trim();
      if (trimmedDescription !== baselineDescription) {
        base.description = trimmedDescription || null;
      }
      if (trackStatus !== existingTrack!.status) base.status = trackStatus;
      if (accessLevel !== existingTrack!.accessLevel) base.accessLevel = accessLevel;
      if (allowLocalPlayback !== existingTrack!.allowLocalPlayback) {
        base.allowLocalPlayback = allowLocalPlayback;
      }
      if (allowDownload !== existingTrack!.allowDownload) base.allowDownload = allowDownload;
      return base;
    };

    const buildExistingRecordingPayload = () => {
      const base: Extract<IntegratedPublishPayload['recording'], {mode: 'existing'}> = {
        mode: 'existing',
        recordingId: selectedExistingRecordingId,
      };
      if (existingRecBaseline && existingRecBaseline.id === selectedExistingRecordingId) {
        if (existingRecTitle.trim() && existingRecTitle.trim() !== existingRecBaseline.title) {
          base.title = existingRecTitle.trim();
        }
        if (existingRecIsrc.trim() !== existingRecBaseline.isrc) {
          base.isrc = existingRecIsrc.trim() || null;
        }
        if (existingRecStatus !== existingRecBaseline.status) {
          base.status = existingRecStatus;
        }
        if (existingRecRecordedAt !== existingRecBaseline.recordedAt) {
          base.recordedAt = existingRecRecordedAt || null;
        }
        if (existingRecNotes.trim() !== existingRecBaseline.notes) {
          base.notes = existingRecNotes.trim() || null;
        }
      }
      return base;
    };

    const buildExistingReleasePayload = () => {
      const base: Extract<IntegratedPublishPayload['release'], {mode: 'existing'}> = {
        mode: 'existing',
        releaseId: selectedExistingReleaseId,
        discNumber,
        trackNumber,
        replaceCover: replaceExistingReleaseCover,
      };
      if (existingRelBaseline && existingRelBaseline.id === selectedExistingReleaseId) {
        if (existingRelTitle.trim() && existingRelTitle.trim() !== existingRelBaseline.title) {
          base.title = existingRelTitle.trim();
        }
        if (existingRelType !== existingRelBaseline.releaseType) {
          base.releaseType = existingRelType;
        }
        if (existingRelStatus !== existingRelBaseline.status) {
          base.status = existingRelStatus;
        }
        if (existingRelFeatured !== existingRelBaseline.isFeatured) {
          base.isFeatured = existingRelFeatured;
        }
        if (existingRelDate !== existingRelBaseline.releaseDate) {
          base.releaseDate = existingRelDate || null;
        }
        if (existingRelCountdown !== existingRelBaseline.showCountdown) {
          base.showCountdown = existingRelCountdown;
        }
        if (existingRelUpc.trim() !== existingRelBaseline.upc) {
          base.upc = existingRelUpc.trim() || null;
        }
        if (existingRelCatalogNumber.trim() !== existingRelBaseline.catalogNumber) {
          base.catalogNumber = existingRelCatalogNumber.trim() || null;
        }
        if (existingRelDistributor.trim() !== existingRelBaseline.distributorName) {
          base.distributorName = existingRelDistributor.trim() || null;
        }
        if (existingRelDescription.trim() !== existingRelBaseline.description) {
          base.description = existingRelDescription.trim() || null;
        }
        if (existingRelPresaveUrl.trim() !== existingRelBaseline.presaveUrl) {
          base.presaveUrl = existingRelPresaveUrl.trim() || null;
        }
        if (existingRelSmartlinkUrl.trim() !== existingRelBaseline.smartlinkUrl) {
          base.smartlinkUrl = existingRelSmartlinkUrl.trim() || null;
        }
      }
      return base;
    };

    const payload: IntegratedPublishPayload = {
      track:
        trackMode === 'existing' && existingTrack
          ? buildExistingTrackPayload()
          : {
              mode: 'create',
              projectId,
              trackType,
              parentTrackId: trackType === 'DERIVED' ? parentTrackId : null,
              versionTypeId: versionTypeId || null,
              title: title.trim(),
              versionLabel: versionLabel.trim() || null,
              description: description.trim() || null,
              status: trackStatus,
              accessLevel,
              allowLocalPlayback,
              allowDownload,
            },
      audio: stagedAudio
        ? {
            stagingId: stagedAudio.stagingId,
            overwrite: overwriteAudio,
          }
        : undefined,
      recording:
        recordingMode === 'skip'
          ? {mode: 'skip'}
          : recordingMode === 'existing'
            ? buildExistingRecordingPayload()
            : {
                mode: 'create',
                title: recordingTitle.trim(),
                isrc: isrc.trim() || null,
                recordedAt: recordedAt || null,
                status: recordingStatus,
                notes: recordingNotes.trim() || null,
              },
      cover: !coverValue
        ? {mode: 'none'}
        : coverValue.origin === 'library' && coverValue.mediaAssetId
          ? {mode: 'library', mediaAssetId: coverValue.mediaAssetId}
          : coverValue.stagingId
            ? {mode: 'staged', stagingId: coverValue.stagingId}
            : {mode: 'none'},
      release:
        releaseMode === 'skip'
          ? {mode: 'skip'}
          : releaseMode === 'existing'
            ? buildExistingReleasePayload()
            : {
                mode: 'create',
                title: releaseTitle.trim(),
                releaseType,
                status: releaseStatus,
                isFeatured,
                releaseDate: releaseDate || null,
                showCountdown,
                upc: upc.trim() || null,
                catalogNumber: catalogNumber.trim() || null,
                distributorName: distributorName.trim() || null,
                description: releaseDescription.trim() || null,
                presaveUrl: presaveUrl.trim() || null,
                smartlinkUrl: smartlinkUrl.trim() || null,
                discNumber,
                trackNumber,
                extraRecordingIds:
                  releaseType !== 'SINGLE' && extraRecordingIds.length > 0
                    ? extraRecordingIds
                    : undefined,
              },
    };

    try {
      const result = await publishIntegratedTrack(payload);
      completedRef.current = true;
      const summaryParts = ['Cadastro salvo com sucesso'];
      if (result.recording) summaryParts.push('gravação vinculada');
      if (result.release) summaryParts.push(`lançamento "${result.release.title}" pronto`);
      onComplete(result.track.id, `${summaryParts.join(' · ')}.`);
    } catch (err) {
      setStepError(formatApiErrorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return (
      <AdminShell
        currentPath={currentPath}
        title="Cadastrar e publicar música"
        subtitle="Preparando fluxo integrado…"
        onNavigate={onNavigate}
      >
        <div className="border border-graphite-border bg-graphite-elevated p-12 flex items-center justify-center gap-3 font-mono text-xs uppercase text-light-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-signal" />
          Carregando projetos e limites do servidor…
        </div>
      </AdminShell>
    );
  }

  if (initError) {
    return (
      <AdminShell
        currentPath={currentPath}
        title="Cadastrar e publicar música"
        onNavigate={onNavigate}
      >
        <div className="border border-red-500/40 bg-red-500/10 p-6 flex flex-col gap-3">
          <p className="font-mono text-xs uppercase tracking-wider text-red-200 font-bold">
            Não foi possível iniciar o fluxo integrado
          </p>
          <p className="font-body text-sm text-red-100">{initError}</p>
          <button
            type="button"
            onClick={() => onNavigate('/config/catalogo')}
            className="w-fit px-4 py-2 border border-graphite-border bg-graphite text-light-ink font-mono text-xs uppercase cursor-pointer"
          >
            Voltar ao catálogo
          </button>
        </div>
      </AdminShell>
    );
  }

  const availableExtraRecordings = allRecordings.filter(
    (r) => recordingMode !== 'existing' || r.id !== selectedExistingRecordingId
  );

  return (
    <AdminShell
      currentPath={currentPath}
      title={
        existingTrack
          ? `Completar lançamento: ${title.trim() || existingTrack.title}`
          : 'Cadastrar e publicar música'
      }
      subtitle="Fluxo integrado em uma única jornada: identificação, áudio com leitura automática de duração e tags, gravação/ISRC, capa e lançamento."
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => onNavigate(existingTrack ? `/config/catalogo/${existingTrack.id}` : '/config/catalogo')}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-graphite-border bg-graphite-elevated hover:border-light-ink-muted text-light-ink-muted hover:text-light-ink font-mono text-xs uppercase tracking-wider cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Cancelar e voltar
        </button>
      }
    >
      <div className="flex flex-col gap-6">
        {/* Stepper horizontal */}
        <div className="border border-graphite-border bg-graphite-elevated p-3 overflow-x-auto">
          <div className="flex items-stretch gap-2 min-w-[680px]">
            {STEPS.map((s, idx) => {
              const Icon = s.Icon;
              const active = s.key === step;
              const completed = idx < currentIdx;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => jumpToStep(s.key)}
                  className={`flex-1 flex items-center gap-2.5 px-3 py-2.5 border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-signal bg-signal/15 text-light-ink'
                      : completed
                        ? 'border-signal/30 bg-graphite text-light-ink hover:border-signal/60'
                        : 'border-graphite-border bg-graphite/60 text-light-ink-muted hover:text-light-ink'
                  }`}
                >
                  <span
                    className={`w-6 h-6 shrink-0 flex items-center justify-center font-mono text-[11px] font-bold border ${
                      active
                        ? 'border-signal bg-signal text-signal-ink'
                        : completed
                          ? 'border-signal/50 text-signal'
                          : 'border-graphite-border text-light-ink-muted'
                    }`}
                  >
                    {completed ? <Check className="w-3.5 h-3.5" /> : s.key}
                  </span>
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-wider truncate flex items-center gap-1.5">
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{s.short}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Alerta de erro da etapa */}
        {stepError && (
          <div className="border border-red-500/50 bg-red-500/10 px-4 py-3 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            <p className="font-body text-sm text-red-100 flex-1">{stepError}</p>
            <button
              type="button"
              onClick={() => setStepError(null)}
              className="text-red-200 hover:text-white cursor-pointer"
              aria-label="Fechar alerta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Conteúdo da etapa */}
        <section className="border border-graphite-border bg-graphite-elevated p-6 sm:p-8 flex flex-col gap-6">
          <div className="border-b border-graphite-border pb-4 flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
              Etapa {step} de F
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-light-ink">
              {STEPS[currentIdx].title}
            </h2>
          </div>

          {/* ===================== ETAPA A — IDENTIFICAÇÃO ===================== */}
          {step === 'A' && (
            <div className="flex flex-col gap-5">
              {existingTrack && (
                <div className="flex flex-col gap-4">
                  <div className="border border-signal/40 bg-signal/10 px-4 py-3 flex flex-col gap-1">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-signal font-bold">
                      Usando música já cadastrada
                    </span>
                    <p className="font-body text-sm text-light-ink">
                      <strong>{title.trim() || existingTrack.title}</strong> ({existingTrack.project?.name ?? 'Projeto'}) —{' '}
                      {existingTrack.trackType === 'PRIMARY' ? 'Música Principal' : 'Versão Derivada'}.
                      Você pode ajustar título, descrição, status e permissões abaixo e completar
                      gravação, ISRC, capa, UPC/EAN, pré-save e smartlink sem duplicar registros.
                    </p>
                  </div>

                  <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-4">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
                      Dados, status e permissões desta música (editáveis aqui)
                    </span>
                    <div className="grid grid-cols-1 gap-4">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Título da música ou versão *
                        </span>
                        <input
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="Ex.: Nome oficial da faixa"
                          className="bg-graphite-elevated border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Descrição / ficha breve
                        </span>
                        <textarea
                          rows={3}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Informações editoriais ou contexto da faixa (deixe em branco para limpar)."
                          className="bg-graphite-elevated border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none resize-y"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Status
                        </span>
                        <select
                          value={trackStatus}
                          onChange={(e) => setTrackStatus(e.target.value as TrackStatus)}
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                        >
                          <option value="DRAFT">Rascunho (DRAFT)</option>
                          <option value="PUBLISHED">Publicada (PUBLISHED)</option>
                          <option value="ARCHIVED">Arquivada (ARCHIVED)</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Nível de acesso
                        </span>
                        <select
                          value={accessLevel}
                          onChange={(e) => setAccessLevel(e.target.value as ContentAccessLevel)}
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                        >
                          <option value="PUBLIC">Público (PUBLIC)</option>
                          <option value="DJ_ONLY">DJ Network (DJ_ONLY)</option>
                          <option value="RESTRICTED">Restrito (RESTRICTED)</option>
                        </select>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-6">
                      <label className="inline-flex items-center gap-2 text-xs text-light-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowLocalPlayback}
                          onChange={(e) => setAllowLocalPlayback(e.target.checked)}
                          className="accent-signal"
                        />
                        Permitir reprodução local (streaming)
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-light-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowDownload}
                          onChange={(e) => setAllowDownload(e.target.checked)}
                          className="accent-signal"
                        />
                        Permitir download
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {!existingTrack && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Projeto musical *
                      </span>
                      <select
                        value={projectId}
                        onChange={(e) => {
                          setProjectId(e.target.value);
                          setParentTrackId('');
                        }}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      >
                        <option value="">Selecione o projeto…</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Tipo de registro *
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['PRIMARY', 'DERIVED'] as TrackType[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              setTrackType(t);
                              if (t === 'PRIMARY') setParentTrackId('');
                            }}
                            className={`px-3 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer transition-colors ${
                              trackType === t
                                ? 'border-signal bg-signal/15 text-light-ink font-bold'
                                : 'border-graphite-border bg-graphite text-light-ink-muted hover:text-light-ink'
                            }`}
                          >
                            {t === 'PRIMARY' ? 'Música Principal' : 'Versão Derivada'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {trackType === 'DERIVED' && (
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Música principal de origem *
                      </span>
                      <select
                        value={parentTrackId}
                        onChange={(e) => setParentTrackId(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      >
                        <option value="">Selecione a música principal…</option>
                        {primaryTracks.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <label className="flex flex-col gap-1.5 md:col-span-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Título da música ou versão *
                      </span>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Ex.: Nome oficial da faixa"
                        className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Tipo de versão
                      </span>
                      <select
                        value={versionTypeId}
                        onChange={(e) => setVersionTypeId(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      >
                        <option value="">Opcional / Padrão</option>
                        {versionTypes.map((vt) => (
                          <option key={vt.id} value={vt.id}>
                            {vt.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Rótulo exibido (opcional)
                      </span>
                      <input
                        type="text"
                        value={versionLabel}
                        onChange={(e) => setVersionLabel(e.target.value)}
                        placeholder="Ex.: Hard Techno, Extended Mix, Acústico"
                        className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Descrição / ficha breve
                    </span>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Informações editoriais ou contexto da faixa (opcional)."
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none resize-y"
                    />
                  </label>

                  <div className="border-t border-graphite-border pt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Status editorial da música
                      </span>
                      <select
                        value={trackStatus}
                        onChange={(e) => setTrackStatus(e.target.value as TrackStatus)}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      >
                        <option value="DRAFT">Rascunho</option>
                        <option value="PUBLISHED">Publicada</option>
                        <option value="ARCHIVED">Arquivada</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Nível de acesso
                      </span>
                      <select
                        value={accessLevel}
                        onChange={(e) => setAccessLevel(e.target.value as ContentAccessLevel)}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      >
                        <option value="PUBLIC">Público (portal aberto)</option>
                        <option value="DJ_ONLY">Exclusivo DJ Network</option>
                        <option value="RESTRICTED">Restrito (apenas admin)</option>
                      </select>
                    </label>

                    <label className="flex items-start gap-3 border border-graphite-border bg-graphite p-3.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowLocalPlayback}
                        onChange={(e) => setAllowLocalPlayback(e.target.checked)}
                        className="mt-0.5 accent-signal"
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-xs uppercase tracking-wider text-light-ink">
                          Permitir reprodução local
                        </span>
                        <span className="font-body text-xs text-light-ink-muted">
                          Habilita streaming do áudio nas páginas autorizadas.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 border border-graphite-border bg-graphite p-3.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowDownload}
                        onChange={(e) => setAllowDownload(e.target.checked)}
                        className="mt-0.5 accent-signal"
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-xs uppercase tracking-wider text-light-ink">
                          Permitir download
                        </span>
                        <span className="font-body text-xs text-light-ink-muted">
                          Independente da reprodução. Aplica política no backend.
                        </span>
                      </div>
                    </label>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ===================== ETAPA B — ARQUIVO DE ÁUDIO ===================== */}
          {step === 'B' && (
            <div className="flex flex-col gap-5">
              <p className="font-body text-sm text-light-ink-muted">
                Envie o arquivo de áudio agora para que o servidor extraia automaticamente a duração real,
                informações técnicas, sugestões de tags ID3 e capa incorporada (APIC). Esta etapa é opcional —
                você pode avançar sem áudio e anexar depois.
              </p>

              {/* Dropzone */}
              {!stagedAudio && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleAudioFile(file);
                  }}
                  className={`border-2 border-dashed p-8 sm:p-10 text-center transition-colors ${
                    dragActive
                      ? 'border-signal bg-signal/10'
                      : 'border-graphite-border bg-graphite hover:border-light-ink-muted'
                  }`}
                >
                  <UploadCloud className="w-8 h-8 mx-auto text-signal mb-3" />
                  <p className="font-display text-base uppercase font-bold text-light-ink">
                    Arraste e solte o arquivo de áudio aqui
                  </p>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted mt-1.5">
                    Formatos: {(uploadLimits?.allowedAudioExtensions ?? ['.mp3', '.wav', '.flac', '.m4a', '.ogg']).join(', ')}
                    {uploadLimits ? ` · Limite: ${uploadLimits.maxUploadSizeMb} MB` : ''}
                  </p>

                  <div className="mt-5 flex justify-center gap-3">
                    <button
                      type="button"
                      disabled={audioUploading}
                      onClick={() => audioInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-signal text-signal-ink font-mono text-xs uppercase tracking-wider font-bold cursor-pointer disabled:opacity-50"
                    >
                      {audioUploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Analisando ({audioProgress}%)…
                        </>
                      ) : (
                        <>
                          <FileAudio className="w-4 h-4" />
                          Selecionar arquivo de áudio
                        </>
                      )}
                    </button>
                    {audioUploading && (
                      <button
                        type="button"
                        onClick={() => uploadAbortRef.current?.abort()}
                        className="px-4 py-2.5 border border-graphite-border bg-graphite-elevated text-light-ink font-mono text-xs uppercase cursor-pointer"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>

                  {audioUploading && (
                    <div className="mt-4 max-w-md mx-auto h-1.5 bg-graphite-elevated overflow-hidden border border-graphite-border">
                      <div
                        className="h-full bg-signal transition-all"
                        style={{width: `${audioProgress}%`}}
                      />
                    </div>
                  )}

                  <input
                    ref={audioInputRef}
                    type="file"
                    accept=".mp3,.wav,.flac,.m4a,.ogg,audio/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleAudioFile(file);
                    }}
                    className="hidden"
                  />
                </div>
              )}

              {audioError && (
                <div className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-100">
                  {audioError}
                </div>
              )}

              {/* Arquivo analisado em staging */}
              {stagedAudio && (
                <div className="border border-signal/40 bg-graphite p-5 flex flex-col gap-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <FileAudio className="w-5 h-5 text-signal shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-light-ink font-bold break-all">
                          {stagedAudio.originalName}
                        </p>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted mt-0.5">
                          {formatFileSize(stagedAudio.sizeBytes)} · {stagedAudio.mimeType} · Em área temporária segura
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveStagedAudio()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-500/40 bg-red-500/10 text-red-200 font-mono text-[10px] uppercase tracking-wider cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover e escolher outro
                    </button>
                  </div>

                  {/* Player de prévia */}
                  <audio
                    controls
                    preload="metadata"
                    src={stagedAudio.audioPreviewUrl}
                    className="w-full"
                  />

                  {/* Grade de metadados técnicos detectados */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="border border-graphite-border bg-graphite-elevated p-3">
                      <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                        Duração real
                      </span>
                      <span className="font-mono text-sm text-signal font-bold">
                        {formatDuration(stagedAudio.metadata.durationSeconds)}
                      </span>
                    </div>
                    <div className="border border-graphite-border bg-graphite-elevated p-3">
                      <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                        Formato / Codec
                      </span>
                      <span className="font-mono text-xs text-light-ink">
                        {stagedAudio.metadata.codec ?? stagedAudio.metadata.container ?? '—'}
                      </span>
                    </div>
                    <div className="border border-graphite-border bg-graphite-elevated p-3">
                      <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                        Bitrate / Sample Rate
                      </span>
                      <span className="font-mono text-xs text-light-ink">
                        {stagedAudio.metadata.bitrateKbps
                          ? `${stagedAudio.metadata.bitrateKbps} kbps`
                          : '—'}
                        {stagedAudio.metadata.sampleRateHz
                          ? ` · ${stagedAudio.metadata.sampleRateHz} Hz`
                          : ''}
                      </span>
                    </div>
                    <div className="border border-graphite-border bg-graphite-elevated p-3">
                      <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                        Capa incorporada (APIC)
                      </span>
                      <span className="font-mono text-xs text-light-ink font-bold">
                        {stagedAudio.embeddedCover ? 'Detectada ✓' : 'Não encontrada'}
                      </span>
                    </div>
                  </div>

                  {/* Aviso de conflito de nome */}
                  {stagedAudio.destinationConflict?.exists && (
                    <div className="border border-amber-400/50 bg-amber-400/10 p-4 flex flex-col gap-2.5">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-amber-200 font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Arquivo com o mesmo nome já existe no armazenamento
                      </p>
                      <p className="font-body text-xs text-amber-100">
                        Caminho de destino: <code className="font-mono">{stagedAudio.destinationConflict.relativePath}</code>.
                        Para proteger arquivos existentes, confirme explicitamente se deseja substituir.
                      </p>
                      <label className="flex items-center gap-2 text-xs font-mono text-amber-100 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overwriteAudio}
                          onChange={(e) => setOverwriteAudio(e.target.checked)}
                          className="accent-signal"
                        />
                        Confirmo que desejo substituir o arquivo existente ao salvar.
                      </label>
                    </div>
                  )}

                  {/* Sugestões de tags ID3 (NUNCA sobrescrevem automaticamente!) */}
                  {(stagedAudio.metadata.tags.title ||
                    stagedAudio.metadata.tags.artist ||
                    stagedAudio.metadata.tags.album ||
                    stagedAudio.metadata.tags.bpm ||
                    stagedAudio.metadata.tags.genre.length > 0) && (
                    <div className="border border-graphite-border bg-graphite-elevated p-4 flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-signal" />
                        <span className="font-mono text-[10px] uppercase tracking-wider text-signal font-bold">
                          Sugestões detectadas nas tags do arquivo (não aplicadas automaticamente)
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {stagedAudio.metadata.tags.title && (
                          <div className="flex items-center justify-between gap-2 border border-graphite-border bg-graphite px-3 py-2">
                            <div className="min-w-0">
                              <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                                Título na tag
                              </span>
                              <span className="font-body text-light-ink truncate block">
                                {stagedAudio.metadata.tags.title}
                              </span>
                            </div>
                            {trackMode === 'create' && (
                              <button
                                type="button"
                                onClick={() => setTitle(stagedAudio.metadata.tags.title!)}
                                className="shrink-0 px-2.5 py-1 border border-signal/50 text-signal font-mono text-[10px] uppercase cursor-pointer hover:bg-signal/15"
                              >
                                Aplicar
                              </button>
                            )}
                          </div>
                        )}
                        {stagedAudio.metadata.tags.artist && (
                          <div className="border border-graphite-border bg-graphite px-3 py-2">
                            <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                              Artista na tag
                            </span>
                            <span className="font-body text-light-ink">
                              {stagedAudio.metadata.tags.artist}
                            </span>
                          </div>
                        )}
                        {stagedAudio.metadata.tags.album && (
                          <div className="border border-graphite-border bg-graphite px-3 py-2">
                            <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                              Álbum na tag
                            </span>
                            <span className="font-body text-light-ink">
                              {stagedAudio.metadata.tags.album}
                            </span>
                          </div>
                        )}
                        {(stagedAudio.metadata.tags.bpm || stagedAudio.metadata.tags.genre.length > 0) && (
                          <div className="border border-graphite-border bg-graphite px-3 py-2">
                            <span className="font-mono text-[10px] uppercase text-light-ink-muted block">
                              Gênero / BPM
                            </span>
                            <span className="font-body text-light-ink">
                              {[
                                ...stagedAudio.metadata.tags.genre,
                                stagedAudio.metadata.tags.bpm
                                  ? `${stagedAudio.metadata.tags.bpm} BPM`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===================== ETAPA C — GRAVAÇÃO E ISRC ===================== */}
          {step === 'C' && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRecordingMode('create')}
                  className={`px-3.5 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer ${
                    recordingMode === 'create'
                      ? 'border-signal bg-signal/15 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted'
                  }`}
                >
                  Criar nova gravação
                </button>
                <button
                  type="button"
                  onClick={() => setRecordingMode('existing')}
                  className={`px-3.5 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer ${
                    recordingMode === 'existing'
                      ? 'border-signal bg-signal/15 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted'
                  }`}
                >
                  Usar gravação existente
                </button>
                <button
                  type="button"
                  disabled={Boolean(stagedAudio)}
                  onClick={() => setRecordingMode('skip')}
                  className={`px-3.5 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40 ${
                    recordingMode === 'skip'
                      ? 'border-signal bg-signal/15 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted'
                  }`}
                >
                  Pular por enquanto
                </button>
              </div>

              {recordingMode === 'create' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <label className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Título da gravação (fonograma) *
                    </span>
                    <input
                      type="text"
                      value={recordingTitle}
                      onChange={(e) => {
                        setRecordingTitleTouched(true);
                        setRecordingTitle(e.target.value);
                      }}
                      placeholder="Ex.: Nome da música — Master"
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Duração (somente leitura do backend)
                    </span>
                    <div className="bg-graphite border border-graphite-border px-3.5 py-2.5 font-mono text-sm text-signal">
                      {formatDuration(stagedAudio?.metadata.durationSeconds ?? null)}
                    </div>
                    <span className="font-body text-[11px] text-light-ink-muted">
                      Preenchida automaticamente pelo servidor quando há áudio analisado.
                    </span>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      ISRC (opcional — nunca gerado automaticamente)
                    </span>
                    <input
                      type="text"
                      value={isrc}
                      onChange={(e) => setIsrc(e.target.value)}
                      placeholder="Ex.: BRXXX2600001"
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 font-mono text-sm text-light-ink focus:border-signal outline-none"
                    />
                    <span className="font-body text-[11px] text-light-ink-muted">
                      Cada fonograma possui seu próprio ISRC (ISO 3901). Deixe vazio se ainda não emitido.
                    </span>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Status da gravação
                    </span>
                    <select
                      value={recordingStatus}
                      onChange={(e) => setRecordingStatus(e.target.value as RecordingStatus)}
                      className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                    >
                      <option value="DRAFT">Rascunho</option>
                      <option value="MASTERED">Masterizada</option>
                      <option value="RELEASED">Lançada</option>
                      <option value="ARCHIVED">Arquivada</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Data de gravação / masterização
                    </span>
                    <input
                      type="date"
                      value={recordedAt}
                      onChange={(e) => setRecordedAt(e.target.value)}
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Observações técnicas
                    </span>
                    <textarea
                      rows={2}
                      value={recordingNotes}
                      onChange={(e) => setRecordingNotes(e.target.value)}
                      placeholder="Notas sobre master, mixagem ou histórico desta gravação (opcional)."
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink resize-y"
                    />
                  </label>
                </div>
              )}

              {recordingMode === 'existing' && (
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Selecionar gravação existente *
                    </span>
                    <select
                      value={selectedExistingRecordingId}
                      onChange={(e) => setSelectedExistingRecordingId(e.target.value)}
                      className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                    >
                      <option value="">Escolha uma gravação…</option>
                      {(existingTrack ? existingTrack.recordings : allRecordings).map((rec) => (
                        <option key={rec.id} value={rec.id}>
                          {rec.title} {rec.isrc ? `· ISRC: ${rec.isrc}` : '· Sem ISRC'}{' '}
                          {rec.durationSeconds ? `· ${formatDuration(rec.durationSeconds)}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  {existingTrack &&
                    existingTrack.recordings.length > 1 &&
                    !selectedExistingRecordingId && (
                      <div className="border border-amber-500/40 bg-amber-950/20 px-4 py-2.5 text-xs text-amber-200">
                        Esta música possui {existingTrack.recordings.length} gravações. Selecione
                        explicitamente qual deseja editar ou vincular — nenhuma foi escolhida
                        automaticamente.
                      </div>
                    )}

                  {selectedExistingRecording && (
                    <div className="border border-graphite-border bg-graphite p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <span className="md:col-span-2 font-mono text-[10px] uppercase tracking-widest text-signal">
                        Editar dados e ISRC da gravação selecionada (sem recriar)
                      </span>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Título da gravação
                        </span>
                        <input
                          type="text"
                          value={existingRecTitle}
                          onChange={(e) => setExistingRecTitle(e.target.value)}
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          ISRC (pertence à gravação / fonograma)
                        </span>
                        <input
                          type="text"
                          value={existingRecIsrc}
                          onChange={(e) => setExistingRecIsrc(e.target.value.toUpperCase())}
                          placeholder="Ex.: BRXXX2600001 (vazio limpa)"
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Status da gravação
                        </span>
                        <select
                          value={existingRecStatus}
                          onChange={(e) =>
                            setExistingRecStatus(e.target.value as RecordingStatus)
                          }
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                        >
                          <option value="DRAFT">Rascunho</option>
                          <option value="MASTERED">Masterizada</option>
                          <option value="RELEASED">Lançada</option>
                          <option value="ARCHIVED">Arquivada</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Data de gravação
                        </span>
                        <input
                          type="date"
                          value={existingRecRecordedAt}
                          onChange={(e) => setExistingRecRecordedAt(e.target.value)}
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5 md:col-span-2">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Observações técnicas
                        </span>
                        <textarea
                          rows={2}
                          value={existingRecNotes}
                          onChange={(e) => setExistingRecNotes(e.target.value)}
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink resize-y"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {recordingMode === 'skip' && (
                <div className="border border-graphite-border bg-graphite px-4 py-3 text-sm text-light-ink-muted">
                  A música será cadastrada sem gravação vinculada agora. Sem gravação e lançamento
                  marcado como <strong className="text-light-ink">Lançado</strong>, ela não aparecerá na página pública do projeto.
                </div>
              )}
            </div>
          )}

          {/* ===================== ETAPA D — CAPA DO LANÇAMENTO ===================== */}
          {step === 'D' && (
            <div className="flex flex-col gap-4">
              {coverError && (
                <div className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-100">
                  {coverError}
                </div>
              )}
              <CoverPicker
                value={coverValue}
                projectId={projectId}
                projects={projects}
                maxSizeMb={uploadLimits?.maxCoverSizeMb ?? 15}
                hasAudioContext={Boolean(stagedAudio)}
                embeddedIssue={stagedAudio?.metadata.embeddedCoverIssue ?? null}
                embeddedAvailable={
                  stagedAudio?.embeddedCover
                    ? {
                        previewUrl: stagedAudio.embeddedCover.previewUrl,
                        label: `${stagedAudio.embeddedCover.originalName} (${stagedAudio.embeddedCover.pictureType ?? 'APIC'})`,
                        width: stagedAudio.embeddedCover.width,
                        height: stagedAudio.embeddedCover.height,
                        sizeBytes: stagedAudio.embeddedCover.sizeBytes,
                        stagingId: stagedAudio.embeddedCover.stagingId,
                      }
                    : null
                }
                uploading={coverUploading}
                onUseEmbedded={handleUseEmbeddedCover}
                onUploadFile={(f) => void handleUploadCoverFile(f)}
                onSelectLibraryItem={handleSelectLibraryCover}
                onRemove={handleRemoveCover}
              />
            </div>
          )}

          {/* ===================== ETAPA E — LANÇAMENTO ===================== */}
          {step === 'E' && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setReleaseMode('create')}
                  className={`px-3.5 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer ${
                    releaseMode === 'create'
                      ? 'border-signal bg-signal/15 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted'
                  }`}
                >
                  Criar novo lançamento
                </button>
                <button
                  type="button"
                  onClick={() => setReleaseMode('existing')}
                  className={`px-3.5 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer ${
                    releaseMode === 'existing'
                      ? 'border-signal bg-signal/15 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted'
                  }`}
                >
                  Vincular a existente
                </button>
                <button
                  type="button"
                  onClick={() => setReleaseMode('skip')}
                  className={`px-3.5 py-2.5 border font-mono text-xs uppercase tracking-wider cursor-pointer ${
                    releaseMode === 'skip'
                      ? 'border-signal bg-signal/15 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted'
                  }`}
                >
                  Não criar lançamento agora
                </button>
              </div>

              {releaseMode === 'create' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <label className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Título do lançamento *
                    </span>
                    <input
                      type="text"
                      value={releaseTitle}
                      onChange={(e) => {
                        setReleaseTitleTouched(true);
                        setReleaseTitle(e.target.value);
                      }}
                      placeholder="Ex.: Nome oficial do single, EP ou álbum"
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink focus:border-signal outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Formato
                    </span>
                    <select
                      value={releaseType}
                      onChange={(e) => setReleaseType(e.target.value as ReleaseType)}
                      className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                    >
                      <option value="SINGLE">Single</option>
                      <option value="EP">EP</option>
                      <option value="ALBUM">Álbum</option>
                      <option value="REMIX_PACK">Remix Pack</option>
                      <option value="OTHER">Outro</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Status do lançamento
                    </span>
                    <select
                      value={releaseStatus}
                      onChange={(e) => setReleaseStatus(e.target.value as ReleaseStatus)}
                      className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                    >
                      <option value="DRAFT">Rascunho</option>
                      <option value="UPCOMING">Em breve (pré-save)</option>
                      <option value="RELEASED">Lançado (visível ao público)</option>
                      <option value="ARCHIVED">Arquivado</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Data de lançamento
                    </span>
                    <input
                      type="date"
                      value={releaseDate}
                      onChange={(e) => setReleaseDate(e.target.value)}
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Disco nº
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={discNumber}
                        onChange={(e) => setDiscNumber(Math.max(1, Number(e.target.value) || 1))}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                        Faixa nº
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={trackNumber}
                        onChange={(e) => setTrackNumber(Math.max(1, Number(e.target.value) || 1))}
                        className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      UPC / EAN (opcional)
                    </span>
                    <input
                      type="text"
                      value={upc}
                      onChange={(e) => setUpc(e.target.value)}
                      placeholder="Código de barras do lançamento"
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 font-mono text-sm text-light-ink"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Número de catálogo (opcional)
                    </span>
                    <input
                      type="text"
                      value={catalogNumber}
                      onChange={(e) => setCatalogNumber(e.target.value)}
                      placeholder="Ex.: AFL-001"
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Distribuidora (opcional)
                    </span>
                    <input
                      type="text"
                      value={distributorName}
                      onChange={(e) => setDistributorName(e.target.value)}
                      placeholder="Nome da distribuidora utilizada"
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      URL de Pré-save (opcional)
                    </span>
                    <input
                      type="url"
                      value={presaveUrl}
                      onChange={(e) => setPresaveUrl(e.target.value)}
                      placeholder="https://..."
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Smartlink (opcional)
                    </span>
                    <input
                      type="url"
                      value={smartlinkUrl}
                      onChange={(e) => setSmartlinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Descrição do lançamento (opcional)
                    </span>
                    <textarea
                      rows={2}
                      value={releaseDescription}
                      onChange={(e) => setReleaseDescription(e.target.value)}
                      className="bg-graphite border border-graphite-border px-3.5 py-2.5 text-sm text-light-ink resize-y"
                    />
                  </label>

                  <label className="flex items-start gap-3 border border-graphite-border bg-graphite p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="mt-0.5 accent-signal"
                    />
                    <div>
                      <span className="font-mono text-xs uppercase tracking-wider text-light-ink block">
                        Destaque na página do projeto
                      </span>
                      <span className="font-body text-xs text-light-ink-muted">
                        Quando ativado e com status Lançado, aparece em evidência no topo da página pública do projeto.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 border border-graphite-border bg-graphite p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCountdown}
                      onChange={(e) => setShowCountdown(e.target.checked)}
                      className="mt-0.5 accent-signal"
                    />
                    <div>
                      <span className="font-mono text-xs uppercase tracking-wider text-light-ink block">
                        Exibir contagem regressiva
                      </span>
                      <span className="font-body text-xs text-light-ink-muted">
                        Útil para lançamentos com status &quot;Em breve&quot; e data futura.
                      </span>
                    </div>
                  </label>

                  {releaseType !== 'SINGLE' && availableExtraRecordings.length > 0 && (
                    <div className="md:col-span-2 border border-graphite-border bg-graphite p-4 flex flex-col gap-3">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-signal font-bold">
                        Incluir outras gravações existentes neste {releaseType}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                        {availableExtraRecordings.map((rec) => {
                          const checked = extraRecordingIds.includes(rec.id);
                          return (
                            <label
                              key={rec.id}
                              className={`flex items-center gap-2.5 px-3 py-2 border text-xs cursor-pointer ${
                                checked
                                  ? 'border-signal bg-signal/10 text-light-ink'
                                  : 'border-graphite-border bg-graphite-elevated text-light-ink-muted'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleExtraRecording(rec.id)}
                                className="accent-signal"
                              />
                              <span className="truncate">
                                {rec.title} {rec.isrc ? `(${rec.isrc})` : ''}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {releaseMode === 'existing' && (
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Selecionar lançamento existente do projeto *
                    </span>
                    <select
                      value={selectedExistingReleaseId}
                      onChange={(e) => setSelectedExistingReleaseId(e.target.value)}
                      className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink"
                    >
                      <option value="">Escolha um lançamento…</option>
                      {projectReleases.map((rel) => (
                        <option key={rel.id} value={rel.id}>
                          {rel.title} · {rel.releaseType ?? 'Lançamento'} · {rel.status}
                          {rel.upc ? ` · UPC: ${rel.upc}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedExistingRelease && (
                    <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
                          Editar UPC/EAN, pré-save, smartlink e metadados do lançamento selecionado
                        </span>
                        {selectedExistingRelease.coverAsset?.publicUrl && (
                          <img
                            src={selectedExistingRelease.coverAsset.publicUrl}
                            alt="Capa atual"
                            className="w-10 h-10 object-cover border border-graphite-border"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            UPC/EAN (pertence ao Release)
                          </span>
                          <input
                            type="text"
                            value={existingRelUpc}
                            onChange={(e) => setExistingRelUpc(e.target.value)}
                            placeholder="Vazio limpa o UPC"
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Número de catálogo
                          </span>
                          <input
                            type="text"
                            value={existingRelCatalogNumber}
                            onChange={(e) => setExistingRelCatalogNumber(e.target.value)}
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            URL de pré-save (presaveUrl)
                          </span>
                          <input
                            type="url"
                            value={existingRelPresaveUrl}
                            onChange={(e) => setExistingRelPresaveUrl(e.target.value)}
                            placeholder="https://... (vazio limpa)"
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Smartlink (smartlinkUrl)
                          </span>
                          <input
                            type="url"
                            value={existingRelSmartlinkUrl}
                            onChange={(e) => setExistingRelSmartlinkUrl(e.target.value)}
                            placeholder="https://... (vazio limpa)"
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Título do lançamento
                          </span>
                          <input
                            type="text"
                            value={existingRelTitle}
                            onChange={(e) => setExistingRelTitle(e.target.value)}
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Formato
                          </span>
                          <select
                            value={existingRelType}
                            onChange={(e) => setExistingRelType(e.target.value as ReleaseType)}
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                          >
                            <option value="SINGLE">Single</option>
                            <option value="EP">EP</option>
                            <option value="ALBUM">Álbum</option>
                            <option value="REMIX_PACK">Pacote de remixes</option>
                            <option value="OTHER">Outro</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Status
                          </span>
                          <select
                            value={existingRelStatus}
                            onChange={(e) => setExistingRelStatus(e.target.value as ReleaseStatus)}
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                          >
                            <option value="DRAFT">Rascunho</option>
                            <option value="UPCOMING">Em breve (pré-save)</option>
                            <option value="RELEASED">Lançado</option>
                            <option value="ARCHIVED">Arquivado</option>
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Data de lançamento
                          </span>
                          <input
                            type="date"
                            value={existingRelDate}
                            onChange={(e) => setExistingRelDate(e.target.value)}
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                            Distribuidora
                          </span>
                          <input
                            type="text"
                            value={existingRelDistributor}
                            onChange={(e) => setExistingRelDistributor(e.target.value)}
                            className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                          />
                        </label>
                      </div>

                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                          Descrição
                        </span>
                        <textarea
                          rows={2}
                          value={existingRelDescription}
                          onChange={(e) => setExistingRelDescription(e.target.value)}
                          className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink"
                        />
                      </label>

                      <div className="flex flex-wrap gap-6">
                        <label className="inline-flex items-center gap-2 text-xs text-light-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={existingRelFeatured}
                            onChange={(e) => setExistingRelFeatured(e.target.checked)}
                            className="accent-signal"
                          />
                          Em destaque no projeto
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-light-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={existingRelCountdown}
                            onChange={(e) => setExistingRelCountdown(e.target.checked)}
                            className="accent-signal"
                          />
                          Exibir contagem regressiva
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 max-w-xs">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase text-light-ink-muted">
                        Disco nº
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={discNumber}
                        onChange={(e) => setDiscNumber(Math.max(1, Number(e.target.value) || 1))}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[11px] uppercase text-light-ink-muted">
                        Faixa nº
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={trackNumber}
                        onChange={(e) => setTrackNumber(Math.max(1, Number(e.target.value) || 1))}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink"
                      />
                    </label>
                  </div>
                  {coverValue && (
                    <label className="flex items-center gap-2 text-xs font-mono text-light-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={replaceExistingReleaseCover}
                        onChange={(e) => setReplaceExistingReleaseCover(e.target.checked)}
                        className="accent-signal"
                      />
                      Aplicar a capa selecionada na Etapa D a este lançamento existente.
                    </label>
                  )}
                </div>
              )}

              {releaseMode === 'skip' && (
                <div className="border border-graphite-border bg-graphite px-4 py-3 text-sm text-light-ink-muted">
                  Nenhum lançamento será criado agora. Você poderá criar ou vincular a música a um
                  lançamento depois diretamente na tela de detalhes da música.
                </div>
              )}
            </div>
          )}

          {/* ===================== ETAPA F — REVISÃO FINAL ===================== */}
          {step === 'F' && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-6 items-start">
                <div className="flex flex-col gap-2">
                  <div className="w-full max-w-[180px] aspect-square border border-graphite-border bg-graphite overflow-hidden flex items-center justify-center">
                    {coverValue?.previewUrl ? (
                      <img
                        src={coverValue.previewUrl}
                        alt="Capa do lançamento"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-mono text-[10px] uppercase text-light-ink-muted text-center px-3">
                        Sem capa
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToStep('D')}
                    className="font-mono text-[10px] uppercase tracking-wider text-signal hover:underline text-left cursor-pointer"
                  >
                    Editar capa →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                        A · Música
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToStep('A')}
                        className="font-mono text-[10px] uppercase text-light-ink-muted hover:text-light-ink cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                    <p className="font-display text-base font-bold text-light-ink">
                      {existingTrack ? title.trim() || existingTrack.title : title || '—'}
                    </p>
                    <p className="font-body text-xs text-light-ink-muted">
                      Projeto: {selectedProject?.name ?? '—'} ·{' '}
                      {trackType === 'PRIMARY' ? 'Principal' : 'Derivada'}
                      {versionLabel ? ` · ${versionLabel}` : ''}
                    </p>
                    <p className="font-mono text-[10px] uppercase text-light-ink-muted">
                      {trackStatus} · {accessLevel} · Play: {allowLocalPlayback ? 'Sim' : 'Não'} · Download:{' '}
                      {allowDownload ? 'Sim' : 'Não'}
                    </p>
                  </div>

                  <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                        B · Arquivo de áudio
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToStep('B')}
                        className="font-mono text-[10px] uppercase text-light-ink-muted hover:text-light-ink cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                    <p className="font-mono text-xs text-light-ink break-all">
                      {stagedAudio ? stagedAudio.originalName : 'Nenhum novo áudio enviado'}
                    </p>
                    <p className="font-mono text-[11px] text-signal">
                      Duração: {formatDuration(effectiveDurationSeconds)}
                    </p>
                    {stagedAudio?.metadata.codec && (
                      <p className="font-mono text-[10px] text-light-ink-muted">
                        {stagedAudio.metadata.codec}
                        {stagedAudio.metadata.bitrateKbps
                          ? ` · ${stagedAudio.metadata.bitrateKbps} kbps`
                          : ''}
                      </p>
                    )}
                  </div>

                  <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                        C · Gravação e ISRC
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToStep('C')}
                        className="font-mono text-[10px] uppercase text-light-ink-muted hover:text-light-ink cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                    {recordingMode === 'skip' ? (
                      <p className="font-body text-xs text-light-ink-muted">Ignorada neste envio.</p>
                    ) : recordingMode === 'existing' ? (
                      <>
                        <p className="font-body text-sm font-bold text-light-ink">
                          {existingRecTitle.trim() ||
                            selectedExistingRecording?.title ||
                            'Gravação existente'}
                        </p>
                        <p className="font-mono text-[10px] text-light-ink-muted">
                          ISRC: {existingRecIsrc.trim() || 'Não informado'} · Status:{' '}
                          {existingRecStatus}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-body text-sm font-bold text-light-ink">{recordingTitle}</p>
                        <p className="font-mono text-[10px] text-light-ink-muted">
                          ISRC: {isrc.trim() || 'Não informado'} · Status: {recordingStatus}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                        E · Lançamento
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToStep('E')}
                        className="font-mono text-[10px] uppercase text-light-ink-muted hover:text-light-ink cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                    {releaseMode === 'skip' ? (
                      <p className="font-body text-xs text-light-ink-muted">
                        Nenhum lançamento será criado agora.
                      </p>
                    ) : releaseMode === 'existing' ? (
                      <>
                        <p className="font-body text-sm font-bold text-light-ink">
                          {existingRelTitle.trim() ||
                            selectedExistingRelease?.title ||
                            'Lançamento existente'}
                        </p>
                        <p className="font-mono text-[10px] text-light-ink-muted">
                          Disco {discNumber}, Faixa {trackNumber} · {existingRelStatus}
                          {existingRelUpc.trim() ? ` · UPC: ${existingRelUpc.trim()}` : ''}
                        </p>
                        {(existingRelPresaveUrl.trim() || existingRelSmartlinkUrl.trim()) && (
                          <p className="font-mono text-[10px] text-light-ink-muted break-all">
                            {existingRelPresaveUrl.trim()
                              ? `Pré-save: ${existingRelPresaveUrl.trim()}`
                              : ''}
                            {existingRelPresaveUrl.trim() && existingRelSmartlinkUrl.trim()
                              ? ' · '
                              : ''}
                            {existingRelSmartlinkUrl.trim()
                              ? `Smartlink: ${existingRelSmartlinkUrl.trim()}`
                              : ''}
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="font-body text-sm font-bold text-light-ink">{releaseTitle}</p>
                        <p className="font-mono text-[10px] text-light-ink-muted">
                          {releaseType} · {releaseStatus}
                          {releaseDate ? ` · ${releaseDate}` : ''}
                          {upc.trim() ? ` · UPC: ${upc.trim()}` : ''}
                          {isFeatured ? ' · Em destaque' : ''}
                        </p>
                        {(presaveUrl.trim() || smartlinkUrl.trim()) && (
                          <p className="font-mono text-[10px] text-light-ink-muted break-all">
                            {presaveUrl.trim() ? `Pré-save: ${presaveUrl.trim()}` : ''}
                            {presaveUrl.trim() && smartlinkUrl.trim() ? ' · ' : ''}
                            {smartlinkUrl.trim() ? `Smartlink: ${smartlinkUrl.trim()}` : ''}
                          </p>
                        )}
                        {extraRecordingIds.length > 0 && (
                          <p className="font-mono text-[10px] text-light-ink-muted">
                            + {extraRecordingIds.length} gravação(ões) extra(s) vinculada(s)
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`border px-4 py-3 text-xs font-body ${
                  isPubliclyVisibleResult
                    ? 'border-signal/50 bg-signal/10 text-light-ink'
                    : 'border-graphite-border bg-graphite text-light-ink-muted'
                }`}
              >
                <strong className="font-mono uppercase tracking-wider text-[10px] block mb-0.5 text-signal">
                  Visibilidade pública resultante
                </strong>
                {isPubliclyVisibleResult
                  ? 'Pronta para aparecer publicamente no portal (música Publicada + Pública, gravação vinculada e lançamento Lançado).'
                  : 'Ainda não será exibida no portal público. Para aparecer, a música precisa estar Publicada + Pública, com gravação vinculada a um lançamento Lançado.'}
              </div>
            </div>
          )}

          {/* Barra de navegação do wizard */}
          <div className="border-t border-graphite-border pt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0 || submitting}
              onClick={goBack}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-graphite-border bg-graphite text-light-ink font-mono text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar
            </button>

            {step !== 'F' ? (
              <button
                type="button"
                disabled={audioUploading || coverUploading}
                onClick={goNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-signal text-signal-ink font-mono text-xs uppercase tracking-wider font-bold cursor-pointer disabled:opacity-50"
              >
                Avançar para Etapa {STEPS[currentIdx + 1].key}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-2 px-6 py-3 bg-signal text-signal-ink font-mono text-xs uppercase tracking-wider font-bold cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Salvando cadastro e lançamento…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Salvar cadastro e lançamento
                  </>
                )}
              </button>
            )}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
