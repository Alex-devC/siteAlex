import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Disc3,
  Eye,
  FileAudio,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Music2,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import {
  createCatalogRelease,
  extractRecordingCover,
  fetchCatalogProjects,
  fetchCatalogReleases,
  fetchCatalogTrackById,
  fetchTrackAudioVisibility,
  fetchVersionTypes,
  formatApiErrorDetails,
  getRecordingAudioStreamUrl,
  linkReleaseRecording,
  searchPrimaryTracks,
  syncTrackAudioVisibility,
  unlinkReleaseRecording,
  updateCatalogRelease,
  updateCatalogTrack,
  uploadReleaseCover,
} from '../../api/catalog';
import {AdminShell} from '../../components/admin/AdminShell';
import {AccessLevelBadge, TrackStatusBadge} from '../../components/admin/AdminBadges';
import {ConfirmModal} from '../../components/admin/ConfirmModal';
import {CoverPicker, type CoverSelectionValue} from '../../components/admin/CoverPicker';
import {PublicationsSection} from '../../components/admin/PublicationsSection';
import {RecordingsSection} from '../../components/admin/RecordingsSection';
import {SmartlinkExtractorPanel} from '../../components/admin/SmartlinkExtractorPanel';
import type {
  CatalogProjectSummaryDTO,
  ContentAccessLevel,
  PublicImageLibraryItemDTO,
  ReleaseDTO,
  ReleaseStatus,
  ReleaseType,
  TrackAudioVisibilityStatusDTO,
  TrackDTO,
  TrackStatus,
  TrackType,
  VersionTypeDTO,
} from '../../types/catalog';

export type EditHubTabId =
  | 'music'
  | 'permissions'
  | 'recordings'
  | 'releases'
  | 'cover'
  | 'publications';

const VALID_TABS: EditHubTabId[] = [
  'music',
  'permissions',
  'recordings',
  'releases',
  'cover',
  'publications',
];

const TAB_ITEMS: Array<{id: EditHubTabId; label: string; shortLabel: string; icon: typeof Music2}> = [
  {id: 'music', label: 'A. Música', shortLabel: 'Música', icon: Music2},
  {id: 'permissions', label: 'B. Permissões', shortLabel: 'Permissões', icon: ShieldCheck},
  {id: 'recordings', label: 'C. Gravações e ISRC', shortLabel: 'Gravações', icon: Disc3},
  {id: 'releases', label: 'D. Lançamentos', shortLabel: 'Lançamentos', icon: Rocket},
  {id: 'cover', label: 'E. Capa e mídia', shortLabel: 'Capa e mídia', icon: ImageIcon},
  {id: 'publications', label: 'F. Publicações externas', shortLabel: 'Publicações', icon: Globe},
];

const RELEASE_TYPE_LABELS: Record<ReleaseType, string> = {
  SINGLE: 'Single',
  EP: 'EP',
  ALBUM: 'Álbum',
  REMIX_PACK: 'Pacote de remixes',
  OTHER: 'Outro',
};

const RELEASE_STATUS_LABELS: Record<ReleaseStatus, string> = {
  DRAFT: 'Rascunho',
  UPCOMING: 'Em breve (pré-save)',
  RELEASED: 'Lançado',
  ARCHIVED: 'Arquivado',
};

const VISIBILITY_LABELS: Record<'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY', string> = {
  PUBLIC: 'Público (musicas/)',
  PRIVATE_DJ: 'DJ Network (dj-network/)',
  ADMIN_ONLY: 'Restrito (outros/)',
};

function toDateInput(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function normalizeUrlOrNull(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface MusicFormState {
  projectId: string;
  title: string;
  trackType: TrackType;
  parentTrackId: string;
  versionTypeId: string;
  versionLabel: string;
  description: string;
  durationSeconds: string;
  status: TrackStatus;
  sortOrder: string;
}

interface PermissionsFormState {
  accessLevel: ContentAccessLevel;
  allowLocalPlayback: boolean;
  allowDownload: boolean;
}

interface ReleaseDraftState {
  title: string;
  releaseType: ReleaseType;
  status: ReleaseStatus;
  isFeatured: boolean;
  releaseDate: string;
  showCountdown: boolean;
  upc: string;
  catalogNumber: string;
  distributorName: string;
  description: string;
  presaveUrl: string;
  smartlinkUrl: string;
}

function trackToMusicForm(t: TrackDTO): MusicFormState {
  return {
    projectId: t.projectId,
    title: t.title,
    trackType: t.trackType,
    parentTrackId: t.parentTrackId ?? '',
    versionTypeId: t.versionTypeId ?? '',
    versionLabel: t.versionLabel ?? '',
    description: t.description ?? '',
    durationSeconds: t.durationSeconds !== null ? String(t.durationSeconds) : '',
    status: t.status,
    sortOrder: String(t.sortOrder ?? 0),
  };
}

function trackToPermissionsForm(t: TrackDTO): PermissionsFormState {
  return {
    accessLevel: t.accessLevel,
    allowLocalPlayback: t.allowLocalPlayback,
    allowDownload: t.allowDownload,
  };
}

function releaseToDraft(r: ReleaseDTO): ReleaseDraftState {
  return {
    title: r.title,
    releaseType: r.releaseType ?? 'SINGLE',
    status: r.status,
    isFeatured: r.isFeatured,
    releaseDate: toDateInput(r.releaseDate),
    showCountdown: r.showCountdown,
    upc: r.upc ?? '',
    catalogNumber: r.catalogNumber ?? '',
    distributorName: r.distributorName ?? '',
    description: r.description ?? '',
    presaveUrl: r.presaveUrl ?? '',
    smartlinkUrl: r.smartlinkUrl ?? '',
  };
}

interface TrackEditHubPageProps {
  currentPath: string;
  trackId: string;
  initialTab?: string;
  onNavigate: (path: string) => void;
}

export function TrackEditHubPage({
  currentPath,
  trackId,
  initialTab,
  onNavigate,
}: TrackEditHubPageProps) {
  const parsedInitialTab: EditHubTabId = VALID_TABS.includes(initialTab as EditHubTabId)
    ? (initialTab as EditHubTabId)
    : 'music';

  const [activeTab, setActiveTab] = useState<EditHubTabId>(parsedInitialTab);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [track, setTrack] = useState<TrackDTO | null>(null);
  const [projects, setProjects] = useState<CatalogProjectSummaryDTO[]>([]);
  const [versionTypes, setVersionTypes] = useState<VersionTypeDTO[]>([]);
  const [projectReleases, setProjectReleases] = useState<ReleaseDTO[]>([]);
  const [primaryCandidates, setPrimaryCandidates] = useState<TrackDTO[]>([]);
  const [parentSearch, setParentSearch] = useState('');
  const [visibilityStatus, setVisibilityStatus] = useState<TrackAudioVisibilityStatusDTO | null>(
    null
  );

  // Estado independente de cada aba (preservado ao trocar de aba)
  const [musicForm, setMusicForm] = useState<MusicFormState | null>(null);
  const [musicBaseline, setMusicBaseline] = useState<MusicFormState | null>(null);
  const [musicSaving, setMusicSaving] = useState(false);
  const [musicFeedback, setMusicFeedback] = useState<{ok: boolean; text: string} | null>(null);

  const [permForm, setPermForm] = useState<PermissionsFormState | null>(null);
  const [permBaseline, setPermBaseline] = useState<PermissionsFormState | null>(null);
  const [permSaving, setPermSaving] = useState(false);
  const [permFeedback, setPermFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [syncingVisibility, setSyncingVisibility] = useState(false);

  const [recordingsFeedback, setRecordingsFeedback] = useState<string | null>(null);

  const [releaseDrafts, setReleaseDrafts] = useState<Record<string, ReleaseDraftState>>({});
  const [releaseBaselines, setReleaseBaselines] = useState<Record<string, ReleaseDraftState>>({});
  const [releaseSavingId, setReleaseSavingId] = useState<string | null>(null);
  const [releaseFeedback, setReleaseFeedback] = useState<
    Record<string, {ok: boolean; text: string} | null>
  >({});
  const [releasesGlobalMsg, setReleasesGlobalMsg] = useState<{ok: boolean; text: string} | null>(
    null
  );

  // Vincular lançamento existente ou criar novo na aba D
  const [linkExistingReleaseId, setLinkExistingReleaseId] = useState('');
  const [linkRecordingId, setLinkRecordingId] = useState('');
  const [linkDisc, setLinkDisc] = useState('1');
  const [linkTrackNum, setLinkTrackNum] = useState('1');
  const [linkingBusy, setLinkingBusy] = useState(false);

  const [showCreateRelease, setShowCreateRelease] = useState(false);
  const [newRelDraft, setNewRelDraft] = useState<ReleaseDraftState>({
    title: '',
    releaseType: 'SINGLE',
    status: 'DRAFT',
    isFeatured: false,
    releaseDate: '',
    showCountdown: false,
    upc: '',
    catalogNumber: '',
    distributorName: '',
    description: '',
    presaveUrl: '',
    smartlinkUrl: '',
  });
  const [newRelBusy, setNewRelBusy] = useState(false);

  const [unlinkTarget, setUnlinkTarget] = useState<{
    releaseId: string;
    releaseTitle: string;
    recordingId: string;
    recordingTitle: string;
  } | null>(null);
  const [unlinking, setUnlinking] = useState(false);

  // Aba E: Capa e mídia (exclusivamente Release.coverAssetId)
  const [coverReleaseId, setCoverReleaseId] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverFeedback, setCoverFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [extractingCover, setExtractingCover] = useState(false);
  const [coverRemoveConfirm, setCoverRemoveConfirm] = useState<ReleaseDTO | null>(null);

  useEffect(() => {
    if (initialTab && VALID_TABS.includes(initialTab as EditHubTabId)) {
      setActiveTab(initialTab as EditHubTabId);
    }
  }, [initialTab]);

  const handleSelectTab = (tab: EditHubTabId) => {
    setActiveTab(tab);
    const qs = new URLSearchParams(window.location.search);
    qs.set('tab', tab);
    window.history.replaceState({}, '', `${window.location.pathname}?${qs.toString()}`);
  };

  const refreshVisibility = useCallback(async (id: string) => {
    try {
      const vis = await fetchTrackAudioVisibility(id);
      setVisibilityStatus(vis);
    } catch {
      setVisibilityStatus(null);
    }
  }, []);

  const refreshReleasesAndDrafts = useCallback(
    async (projectId: string, preserveDirty = true) => {
      const rels = await fetchCatalogReleases({projectId});
      setProjectReleases(rels);
      setReleaseBaselines((prevBase) => {
        const nextBase: Record<string, ReleaseDraftState> = {};
        for (const r of rels) nextBase[r.id] = releaseToDraft(r);
        setReleaseDrafts((prevDrafts) => {
          const nextDrafts: Record<string, ReleaseDraftState> = {};
          for (const r of rels) {
            const fresh = releaseToDraft(r);
            const oldBase = prevBase[r.id];
            const oldDraft = prevDrafts[r.id];
            const wasDirty =
              preserveDirty &&
              oldBase &&
              oldDraft &&
              JSON.stringify(oldBase) !== JSON.stringify(oldDraft);
            nextDrafts[r.id] = wasDirty ? oldDraft : fresh;
          }
          return nextDrafts;
        });
        return nextBase;
      });
      return rels;
    },
    []
  );

  const loadAll = useCallback(
    async (preserveDirty = false) => {
      if (!preserveDirty) setLoading(true);
      setLoadError(null);
      try {
        const [loadedTrack, projList, vtList] = await Promise.all([
          fetchCatalogTrackById(trackId, true),
          fetchCatalogProjects(),
          fetchVersionTypes(false),
        ]);
        setTrack(loadedTrack);
        setProjects(projList);
        setVersionTypes(vtList);

        const nextMusic = trackToMusicForm(loadedTrack);
        const nextPerm = trackToPermissionsForm(loadedTrack);

        if (!preserveDirty) {
          setMusicForm(nextMusic);
          setMusicBaseline(nextMusic);
          setPermForm(nextPerm);
          setPermBaseline(nextPerm);
          setNewRelDraft((prev) => ({
            ...prev,
            title: prev.title || loadedTrack.title,
          }));
        } else {
          setMusicBaseline((oldBase) => {
            setMusicForm((oldForm) => {
              const isDirty =
                oldBase && oldForm && JSON.stringify(oldBase) !== JSON.stringify(oldForm);
              return isDirty ? oldForm : nextMusic;
            });
            return nextMusic;
          });
          setPermBaseline((oldBase) => {
            setPermForm((oldForm) => {
              const isDirty =
                oldBase && oldForm && JSON.stringify(oldBase) !== JSON.stringify(oldForm);
              return isDirty ? oldForm : nextPerm;
            });
            return nextPerm;
          });
        }

        if (loadedTrack.recordings.length === 1) {
          setLinkRecordingId(loadedTrack.recordings[0].id);
        }

        const [rels] = await Promise.all([
          refreshReleasesAndDrafts(loadedTrack.projectId, preserveDirty),
          refreshVisibility(loadedTrack.id),
        ]);

        const linkedIds = new Set(
          loadedTrack.recordings.flatMap((r) => r.releaseLinks.map((l) => l.releaseId))
        );
        const firstLinked = rels.find((r) => linkedIds.has(r.id));
        if (firstLinked) {
          setCoverReleaseId((prev) => (prev && linkedIds.has(prev) ? prev : firstLinked.id));
        }
      } catch (err) {
        setLoadError(formatApiErrorDetails(err));
      } finally {
        setLoading(false);
      }
    },
    [refreshReleasesAndDrafts, refreshVisibility, trackId]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  // Busca músicas principais ao editar tipo DERIVED
  useEffect(() => {
    if (!musicForm || musicForm.trackType !== 'DERIVED' || !musicForm.projectId) return;
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      try {
        const list = await searchPrimaryTracks({
          projectId: musicForm.projectId,
          search: parentSearch,
        });
        if (!cancelled) {
          setPrimaryCandidates(list.filter((c) => c.id !== trackId));
        }
      } catch {
        if (!cancelled) setPrimaryCandidates([]);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [musicForm?.projectId, musicForm?.trackType, parentSearch, trackId]);

  const linkedReleases = useMemo(() => {
    if (!track) return [];
    const linkedIds = new Set(
      track.recordings.flatMap((r) => r.releaseLinks.map((l) => l.releaseId))
    );
    return projectReleases.filter((r) => linkedIds.has(r.id));
  }, [projectReleases, track]);

  const unlinkedProjectReleases = useMemo(() => {
    const linkedIds = new Set(linkedReleases.map((r) => r.id));
    return projectReleases.filter((r) => !linkedIds.has(r.id));
  }, [linkedReleases, projectReleases]);

  const selectedCoverRelease = useMemo(
    () => linkedReleases.find((r) => r.id === coverReleaseId) ?? linkedReleases[0] ?? null,
    [coverReleaseId, linkedReleases]
  );

  const recordingsWithAudio = useMemo(
    () => (track ? track.recordings.filter((r) => Boolean(r.audioAssetId)) : []),
    [track]
  );

  const isMusicDirty =
    musicForm !== null &&
    musicBaseline !== null &&
    JSON.stringify(musicForm) !== JSON.stringify(musicBaseline);

  const isPermDirty =
    permForm !== null &&
    permBaseline !== null &&
    JSON.stringify(permForm) !== JSON.stringify(permBaseline);

  const isAnyReleaseDirty = useMemo(
    () =>
      linkedReleases.some((r) => {
        const base = releaseBaselines[r.id];
        const draft = releaseDrafts[r.id];
        return base && draft && JSON.stringify(base) !== JSON.stringify(draft);
      }),
    [linkedReleases, releaseBaselines, releaseDrafts]
  );

  const hasVisibilityMismatch = Boolean(visibilityStatus?.hasMismatch);

  // --- Handlers de salvamento ---
  const handleSaveMusic = async (e: FormEvent) => {
    e.preventDefault();
    if (!musicForm || !track) return;
    setMusicFeedback(null);

    if (!musicForm.title.trim()) {
      setMusicFeedback({ok: false, text: 'Informe o título da música.'});
      return;
    }
    if (musicForm.trackType === 'DERIVED' && !musicForm.parentTrackId) {
      setMusicFeedback({
        ok: false,
        text: 'Uma versão derivada exige selecionar uma música principal.',
      });
      return;
    }

    let durationSeconds: number | null = null;
    if (musicForm.durationSeconds.trim() !== '') {
      const parsed = Number(musicForm.durationSeconds.trim());
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 86400) {
        setMusicFeedback({ok: false, text: 'Duração inválida. Use segundos inteiros (0 a 86400).'});
        return;
      }
      durationSeconds = parsed;
    }

    const parsedOrder = Number(musicForm.sortOrder.trim() || '0');
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 9999) {
      setMusicFeedback({ok: false, text: 'Ordem inválida. Use um inteiro entre 0 e 9999.'});
      return;
    }

    setMusicSaving(true);
    try {
      await updateCatalogTrack(track.id, {
        projectId: musicForm.projectId,
        title: musicForm.title.trim(),
        trackType: musicForm.trackType,
        parentTrackId: musicForm.trackType === 'DERIVED' ? musicForm.parentTrackId || null : null,
        versionTypeId: musicForm.versionTypeId || null,
        versionLabel: musicForm.versionLabel.trim() || null,
        description: musicForm.description.trim() || null,
        durationSeconds,
        status: musicForm.status,
        sortOrder: parsedOrder,
      });
      const fresh = await fetchCatalogTrackById(track.id, true);
      setTrack(fresh);
      const nextMusic = trackToMusicForm(fresh);
      setMusicForm(nextMusic);
      setMusicBaseline(nextMusic);
      setMusicFeedback({ok: true, text: 'Alterações da música salvas no PostgreSQL.'});
    } catch (err) {
      setMusicFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setMusicSaving(false);
    }
  };

  const handleSavePermissions = async (e: FormEvent) => {
    e.preventDefault();
    if (!permForm || !track) return;
    setPermFeedback(null);
    setPermSaving(true);
    try {
      await updateCatalogTrack(track.id, {
        accessLevel: permForm.accessLevel,
        allowLocalPlayback: permForm.allowLocalPlayback,
        allowDownload: permForm.allowDownload,
      });
      // Refetch explícito do PostgreSQL após salvar
      const fresh = await fetchCatalogTrackById(track.id, true);
      setTrack(fresh);
      const nextPerm = trackToPermissionsForm(fresh);
      setPermForm(nextPerm);
      setPermBaseline(nextPerm);
      await refreshVisibility(fresh.id);
      setPermFeedback({
        ok: true,
        text: `Permissões salvas e confirmadas no PostgreSQL: ${fresh.accessLevel} · Reprodução local: ${fresh.allowLocalPlayback ? 'Sim' : 'Não'} · Download: ${fresh.allowDownload ? 'Sim' : 'Não'}.`,
      });
    } catch (err) {
      setPermFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setPermSaving(false);
    }
  };

  const handleSyncVisibility = async () => {
    if (!track) return;
    setSyncingVisibility(true);
    setPermFeedback(null);
    try {
      const res = await syncTrackAudioVisibility(track.id);
      setVisibilityStatus(res.status);
      setPermFeedback({
        ok: true,
        text:
          res.movedCount > 0
            ? `${res.movedCount} arquivo(s) de áudio movido(s) e reclassificado(s) com integridade verificada.`
            : 'Todos os arquivos de áudio já estavam alinhados com as permissões atuais.',
      });
    } catch (err) {
      setPermFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setSyncingVisibility(false);
    }
  };

  const handleSaveRelease = async (releaseId: string) => {
    const draft = releaseDrafts[releaseId];
    if (!draft) return;
    setReleaseFeedback((p) => ({...p, [releaseId]: null}));

    if (!draft.title.trim()) {
      setReleaseFeedback((p) => ({
        ...p,
        [releaseId]: {ok: false, text: 'Informe o título do lançamento.'},
      }));
      return;
    }

    const presaveUrl = normalizeUrlOrNull(draft.presaveUrl);
    const smartlinkUrl = normalizeUrlOrNull(draft.smartlinkUrl);
    for (const [label, url] of [
      ['URL de pré-save', presaveUrl],
      ['Smartlink', smartlinkUrl],
    ] as const) {
      if (url) {
        try {
          const parsed = new URL(url);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            setReleaseFeedback((p) => ({
              ...p,
              [releaseId]: {ok: false, text: `${label} deve usar http:// ou https://.`},
            }));
            return;
          }
        } catch {
          setReleaseFeedback((p) => ({
            ...p,
            [releaseId]: {ok: false, text: `${label} inválida.`},
          }));
          return;
        }
      }
    }

    setReleaseSavingId(releaseId);
    try {
      const updated = await updateCatalogRelease(releaseId, {
        title: draft.title.trim(),
        releaseType: draft.releaseType,
        status: draft.status,
        isFeatured: draft.isFeatured,
        releaseDate: draft.releaseDate.trim() || null,
        showCountdown: draft.showCountdown,
        upc: draft.upc.trim() || null,
        catalogNumber: draft.catalogNumber.trim() || null,
        distributorName: draft.distributorName.trim() || null,
        description: draft.description.trim() || null,
        presaveUrl,
        smartlinkUrl,
      });
      const freshDraft = releaseToDraft(updated);
      setProjectReleases((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setReleaseBaselines((prev) => ({...prev, [updated.id]: freshDraft}));
      setReleaseDrafts((prev) => ({...prev, [updated.id]: freshDraft}));
      setReleaseFeedback((p) => ({
        ...p,
        [releaseId]: {
          ok: true,
          text: 'Lançamento salvo no PostgreSQL (incluindo UPC/EAN, pré-save e smartlink).',
        },
      }));
    } catch (err) {
      setReleaseFeedback((p) => ({
        ...p,
        [releaseId]: {ok: false, text: formatApiErrorDetails(err)},
      }));
    } finally {
      setReleaseSavingId(null);
    }
  };

  const handleLinkExistingRelease = async (e: FormEvent) => {
    e.preventDefault();
    if (!track || !linkExistingReleaseId || !linkRecordingId) {
      setReleasesGlobalMsg({
        ok: false,
        text: 'Selecione o lançamento existente e a gravação que será vinculada.',
      });
      return;
    }
    setLinkingBusy(true);
    setReleasesGlobalMsg(null);
    try {
      await linkReleaseRecording(linkExistingReleaseId, {
        recordingId: linkRecordingId,
        discNumber: Math.max(1, Number(linkDisc) || 1),
        trackNumber: Math.max(1, Number(linkTrackNum) || 1),
      });
      setLinkExistingReleaseId('');
      await loadAll(true);
      setReleasesGlobalMsg({ok: true, text: 'Gravação vinculada ao lançamento existente.'});
    } catch (err) {
      setReleasesGlobalMsg({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleCreateRelease = async (e: FormEvent) => {
    e.preventDefault();
    if (!track || !newRelDraft.title.trim()) {
      setReleasesGlobalMsg({ok: false, text: 'Informe o título do novo lançamento.'});
      return;
    }
    setNewRelBusy(true);
    setReleasesGlobalMsg(null);
    try {
      const created = await createCatalogRelease({
        projectId: track.projectId,
        title: newRelDraft.title.trim(),
        releaseType: newRelDraft.releaseType,
        status: newRelDraft.status,
        isFeatured: newRelDraft.isFeatured,
        releaseDate: newRelDraft.releaseDate.trim() || null,
        showCountdown: newRelDraft.showCountdown,
        upc: newRelDraft.upc.trim() || null,
        catalogNumber: newRelDraft.catalogNumber.trim() || null,
        distributorName: newRelDraft.distributorName.trim() || null,
        description: newRelDraft.description.trim() || null,
        presaveUrl: normalizeUrlOrNull(newRelDraft.presaveUrl),
        smartlinkUrl: normalizeUrlOrNull(newRelDraft.smartlinkUrl),
      });
      if (linkRecordingId) {
        await linkReleaseRecording(created.id, {
          recordingId: linkRecordingId,
          discNumber: Math.max(1, Number(linkDisc) || 1),
          trackNumber: Math.max(1, Number(linkTrackNum) || 1),
        });
      }
      setShowCreateRelease(false);
      setCoverReleaseId(created.id);
      await loadAll(true);
      setReleasesGlobalMsg({
        ok: true,
        text: `Lançamento "${created.title}" criado${linkRecordingId ? ' e vinculado à gravação' : ''}.`,
      });
    } catch (err) {
      setReleasesGlobalMsg({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setNewRelBusy(false);
    }
  };

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget) return;
    setUnlinking(true);
    setReleasesGlobalMsg(null);
    try {
      await unlinkReleaseRecording(unlinkTarget.releaseId, unlinkTarget.recordingId);
      setUnlinkTarget(null);
      await loadAll(true);
      setReleasesGlobalMsg({
        ok: true,
        text: 'Vínculo entre gravação e lançamento removido (registros preservados).',
      });
    } catch (err) {
      setUnlinkTarget(null);
      setReleasesGlobalMsg({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setUnlinking(false);
    }
  };

  // --- Capa do Release (Aba E) ---
  const currentCoverValue: CoverSelectionValue | null = selectedCoverRelease?.coverAsset
    ? {
        origin: 'existing',
        previewUrl:
          selectedCoverRelease.coverAsset.publicUrl ??
          `/api/v1/media/public/${selectedCoverRelease.coverAsset.relativePath}`,
        label: selectedCoverRelease.coverAsset.originalName,
        width: selectedCoverRelease.coverAsset.width,
        height: selectedCoverRelease.coverAsset.height,
        sizeBytes: selectedCoverRelease.coverAsset.sizeBytes,
        mediaAssetId: selectedCoverRelease.coverAsset.id,
      }
    : null;

  const handleCoverUpload = async (file: File) => {
    if (!selectedCoverRelease) return;
    setCoverBusy(true);
    setCoverFeedback(null);
    try {
      const res = await uploadReleaseCover(selectedCoverRelease.id, file, false);
      setProjectReleases((prev) =>
        prev.map((r) => (r.id === res.release.id ? res.release : r))
      );
      setCoverFeedback({
        ok: true,
        text: `Capa atualizada em Release.coverAssetId para "${res.release.title}".`,
      });
    } catch (err) {
      setCoverFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setCoverBusy(false);
    }
  };

  const handleCoverSelectLibrary = async (item: PublicImageLibraryItemDTO) => {
    if (!selectedCoverRelease) return;
    setCoverBusy(true);
    setCoverFeedback(null);
    try {
      const updated = await updateCatalogRelease(selectedCoverRelease.id, {
        coverAssetId: item.id,
      });
      setProjectReleases((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setCoverFeedback({
        ok: true,
        text: `Imagem "${item.originalName}" vinculada como capa de "${updated.title}".`,
      });
    } catch (err) {
      setCoverFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setCoverBusy(false);
    }
  };

  const handleExtractCoverFromAudio = async (recordingId: string) => {
    if (!selectedCoverRelease) return;
    setExtractingCover(true);
    setCoverFeedback(null);
    try {
      const res = await extractRecordingCover(recordingId, {
        releaseId: selectedCoverRelease.id,
        overwrite: false,
      });
      if (res.release) {
        setProjectReleases((prev) =>
          prev.map((r) => (r.id === res.release!.id ? res.release! : r))
        );
      }
      setCoverFeedback({
        ok: true,
        text: `Capa extraída do áudio e salva em "${selectedCoverRelease.title}".`,
      });
    } catch (err) {
      setCoverFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setExtractingCover(false);
    }
  };

  const handleConfirmRemoveCover = async () => {
    if (!coverRemoveConfirm) return;
    setCoverBusy(true);
    setCoverFeedback(null);
    try {
      const updated = await updateCatalogRelease(coverRemoveConfirm.id, {coverAssetId: null});
      setProjectReleases((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setCoverRemoveConfirm(null);
      setCoverFeedback({
        ok: true,
        text: `Capa removida do lançamento "${updated.title}". O arquivo na biblioteca foi preservado.`,
      });
    } catch (err) {
      setCoverRemoveConfirm(null);
      setCoverFeedback({ok: false, text: formatApiErrorDetails(err)});
    } finally {
      setCoverBusy(false);
    }
  };

  const isTabDirty = (id: EditHubTabId): boolean => {
    if (id === 'music') return isMusicDirty;
    if (id === 'permissions') return isPermDirty;
    if (id === 'releases') return isAnyReleaseDirty;
    return false;
  };

  return (
    <AdminShell
      currentPath={currentPath}
      title={track ? `Editar · ${track.title}` : 'Central de edição do catálogo'}
      subtitle={
        track
          ? `${track.trackType === 'PRIMARY' ? 'Música principal' : 'Versão derivada'} · ${track.project?.name ?? track.projectId} · Edição integrada por seção com salvamento independente.`
          : 'Carregando registro do catálogo musical.'
      }
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate(`/config/catalogo/${trackId}`)}
            className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Detalhes
          </button>
          <button
            type="button"
            onClick={() => onNavigate(`/config/publicar?trackId=${encodeURIComponent(trackId)}`)}
            className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink hover:border-signal cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            Abrir assistente
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {loadError && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {loadError}
          </div>
        )}

        {loading || !track || !musicForm || !permForm ? (
          <div className="border border-graphite-border bg-graphite-elevated p-10 text-center font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            {loadError ? 'Não foi possível carregar o registro.' : 'Carregando central de edição...'}
          </div>
        ) : (
          <>
            {/* Resumo superior compacto */}
            <div className="border border-graphite-border bg-graphite-elevated px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <TrackStatusBadge status={track.status} />
                <AccessLevelBadge accessLevel={track.accessLevel} />
                <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                  Reprodução: {track.allowLocalPlayback ? 'Sim' : 'Não'} · Download:{' '}
                  {track.allowDownload ? 'Sim' : 'Não'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-light-ink-muted">
                <span>{track.recordings.length} gravação(ões)</span>
                <span>{linkedReleases.length} lançamento(s)</span>
                <span>{track.publications.length} publicação(ões)</span>
              </div>
            </div>

            {hasVisibilityMismatch && (
              <div className="border border-amber-500/60 bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Atenção: visibilidade de arquivo de áudio desalinhada com as permissões
                    </p>
                    <p className="mt-0.5 text-amber-200/80">
                      Um ou mais arquivos de áudio estão salvos em uma pasta/visibilidade diferente
                      da configuração atual da música ({track.accessLevel} / reprodução local:{' '}
                      {track.allowLocalPlayback ? 'Sim' : 'Não'}).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectTab('permissions')}
                  className="px-3 py-1.5 border border-amber-400/60 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-100 hover:bg-amber-900/40 cursor-pointer shrink-0"
                >
                  Revisar em B. Permissões
                </button>
              </div>
            )}

            {/* Barra de abas A–F */}
            <div className="border-b border-graphite-border flex gap-1 overflow-x-auto">
              {TAB_ITEMS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                const dirty = isTabDirty(tab.id);
                const warn = tab.id === 'permissions' && hasVisibilityMismatch;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-widest border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-signal text-signal bg-graphite-elevated/70'
                        : 'border-transparent text-light-ink-muted hover:text-light-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {dirty && (
                      <span
                        title="Alterações não salvas"
                        className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                      />
                    )}
                    {warn && !dirty && (
                      <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* ABA A: MÚSICA */}
            <form
              onSubmit={(e) => void handleSaveMusic(e)}
              className={`border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-5 ${
                activeTab !== 'music' ? 'hidden' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-border pb-3">
                <div>
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                    A. Dados principais da música
                  </h2>
                  <p className="font-body text-xs text-light-ink-muted mt-1">
                    Atualiza somente os campos do registro Track sem apagar gravações, lançamentos
                    ou publicações.
                  </p>
                </div>
                {isMusicDirty && (
                  <span className="font-mono text-[10px] uppercase tracking-widest text-amber-300 border border-amber-500/40 bg-amber-950/30 px-2 py-1">
                    Alterações não salvas
                  </span>
                )}
              </div>

              {musicFeedback && (
                <div
                  className={`px-4 py-3 text-xs border ${
                    musicFeedback.ok
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                      : 'border-signal bg-signal/10 text-light-ink'
                  }`}
                >
                  {musicFeedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Projeto musical *
                  </span>
                  <select
                    value={musicForm.projectId}
                    onChange={(e) =>
                      setMusicForm((p) => (p ? {...p, projectId: e.target.value} : p))
                    }
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                  >
                    {projects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.name} ({proj.projectCode})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Título *
                  </span>
                  <input
                    type="text"
                    required
                    value={musicForm.title}
                    onChange={(e) => setMusicForm((p) => (p ? {...p, title: e.target.value} : p))}
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Hierarquia
                  </span>
                  <select
                    value={musicForm.trackType}
                    onChange={(e) =>
                      setMusicForm((p) =>
                        p
                          ? {
                              ...p,
                              trackType: e.target.value as TrackType,
                              parentTrackId:
                                e.target.value === 'PRIMARY' ? '' : p.parentTrackId,
                            }
                          : p
                      )
                    }
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                  >
                    <option value="PRIMARY">PRIMARY (Música principal)</option>
                    <option value="DERIVED">DERIVED (Versão derivada)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Status
                  </span>
                  <select
                    value={musicForm.status}
                    onChange={(e) =>
                      setMusicForm((p) => (p ? {...p, status: e.target.value as TrackStatus} : p))
                    }
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                  >
                    <option value="DRAFT">Rascunho (DRAFT)</option>
                    <option value="PUBLISHED">Publicada (PUBLISHED)</option>
                    <option value="ARCHIVED">Arquivada (ARCHIVED)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Ordem (sortOrder)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={musicForm.sortOrder}
                    onChange={(e) =>
                      setMusicForm((p) => (p ? {...p, sortOrder: e.target.value} : p))
                    }
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                  />
                </label>
              </div>

              {musicForm.trackType === 'DERIVED' && (
                <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
                    Música principal (mãe)
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={parentSearch}
                      onChange={(e) => setParentSearch(e.target.value)}
                      placeholder="Buscar música principal pelo título..."
                      className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                    />
                    <select
                      value={musicForm.parentTrackId}
                      onChange={(e) =>
                        setMusicForm((p) => (p ? {...p, parentTrackId: e.target.value} : p))
                      }
                      className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                    >
                      <option value="">Selecione a música principal...</option>
                      {primaryCandidates.map((cand) => (
                        <option key={cand.id} value={cand.id}>
                          {cand.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Tipo de versão
                  </span>
                  <select
                    value={musicForm.versionTypeId}
                    onChange={(e) =>
                      setMusicForm((p) => (p ? {...p, versionTypeId: e.target.value} : p))
                    }
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                  >
                    <option value="">Nenhum</option>
                    {versionTypes.map((vt) => (
                      <option key={vt.id} value={vt.id}>
                        {vt.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Rótulo de versão exibido
                  </span>
                  <input
                    type="text"
                    value={musicForm.versionLabel}
                    onChange={(e) =>
                      setMusicForm((p) => (p ? {...p, versionLabel: e.target.value} : p))
                    }
                    placeholder="Ex.: Extended Mix, Acoustic..."
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Duração (segundos)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={86400}
                    value={musicForm.durationSeconds}
                    onChange={(e) =>
                      setMusicForm((p) => (p ? {...p, durationSeconds: e.target.value} : p))
                    }
                    placeholder="Ex.: 178"
                    className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Descrição
                </span>
                <textarea
                  rows={4}
                  value={musicForm.description}
                  onChange={(e) =>
                    setMusicForm((p) => (p ? {...p, description: e.target.value} : p))
                  }
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-graphite-border">
                <button
                  type="submit"
                  disabled={musicSaving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                >
                  {musicSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Salvar alterações
                </button>
              </div>
            </form>

            {/* ABA B: PERMISSÕES */}
            <div className={`flex flex-col gap-5 ${activeTab !== 'permissions' ? 'hidden' : ''}`}>
              <form
                onSubmit={(e) => void handleSavePermissions(e)}
                className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-border pb-3">
                  <div>
                    <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                      B. Permissões de acesso, reprodução e download
                    </h2>
                    <p className="font-body text-xs text-light-ink-muted mt-1">
                      Três controles independentes persistidos diretamente no PostgreSQL via PATCH
                      /api/v1/catalog/tracks/:id.
                    </p>
                  </div>
                  {isPermDirty && (
                    <span className="font-mono text-[10px] uppercase tracking-widest text-amber-300 border border-amber-500/40 bg-amber-950/30 px-2 py-1">
                      Alterações não salvas
                    </span>
                  )}
                </div>

                {permFeedback && (
                  <div
                    className={`px-4 py-3 text-xs border ${
                      permFeedback.ok
                        ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                        : 'border-signal bg-signal/10 text-light-ink'
                    }`}
                  >
                    {permFeedback.text}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(
                    [
                      {
                        value: 'PUBLIC' as const,
                        title: 'Público (PUBLIC)',
                        desc: 'Elegível para exibição nas páginas públicas quando o status for PUBLISHED.',
                      },
                      {
                        value: 'DJ_ONLY' as const,
                        title: 'DJ Network (DJ_ONLY)',
                        desc: 'Reservado para DJs autorizados. Bloqueado no catálogo público.',
                      },
                      {
                        value: 'RESTRICTED' as const,
                        title: 'Restrito (RESTRICTED)',
                        desc: 'Acesso exclusivo interno/administrativo.',
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = permForm.accessLevel === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`border p-4 cursor-pointer flex flex-col gap-1.5 transition-colors ${
                          selected
                            ? 'border-signal bg-signal/10'
                            : 'border-graphite-border bg-graphite hover:border-light-ink-muted'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="hub-accessLevel"
                            checked={selected}
                            onChange={() =>
                              setPermForm((p) => (p ? {...p, accessLevel: opt.value} : p))
                            }
                            className="accent-signal"
                          />
                          <span className="font-mono text-xs font-bold uppercase tracking-wider text-light-ink">
                            {opt.title}
                          </span>
                        </div>
                        <p className="font-body text-xs text-light-ink-muted pl-5">{opt.desc}</p>
                      </label>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="border border-graphite-border bg-graphite p-4 flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permForm.allowLocalPlayback}
                      onChange={(e) =>
                        setPermForm((p) =>
                          p ? {...p, allowLocalPlayback: e.target.checked} : p
                        )
                      }
                      className="mt-1 accent-signal"
                    />
                    <div>
                      <span className="block font-mono text-xs font-bold uppercase tracking-wider text-light-ink">
                        Permitir reprodução local (streaming)
                      </span>
                      <span className="block font-body text-xs text-light-ink-muted mt-1">
                        Controle independente. O streaming público exige PUBLIC + PUBLISHED +
                        reprodução local ativa + arquivo de áudio em pasta pública.
                      </span>
                    </div>
                  </label>

                  <label className="border border-graphite-border bg-graphite p-4 flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permForm.allowDownload}
                      onChange={(e) =>
                        setPermForm((p) => (p ? {...p, allowDownload: e.target.checked} : p))
                      }
                      className="mt-1 accent-signal"
                    />
                    <div>
                      <span className="block font-mono text-xs font-bold uppercase tracking-wider text-light-ink">
                        Permitir download
                      </span>
                      <span className="block font-body text-xs text-light-ink-muted mt-1">
                        Controle independente da reprodução. Pode permitir streaming sem download ou
                        download autorizado separadamente.
                      </span>
                    </div>
                  </label>
                </div>

                <div className="flex items-center justify-end pt-3 border-t border-graphite-border">
                  <button
                    type="submit"
                    disabled={permSaving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                  >
                    {permSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Salvar alterações
                  </button>
                </div>
              </form>

              {/* Diagnóstico de alinhamento físico dos arquivos de áudio */}
              <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-border pb-3">
                  <div>
                    <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-light-ink">
                      Diagnóstico de armazenamento e visibilidade dos áudios
                    </h3>
                    <p className="font-body text-xs text-light-ink-muted mt-1">
                      Alterar permissões não move arquivos automaticamente. Revise o destino físico
                      e, se desejar, execute a reclassificação segura abaixo.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void refreshVisibility(track.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink hover:border-light-ink cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Reverificar
                    </button>
                    {visibilityStatus?.hasMismatch && (
                      <button
                        type="button"
                        disabled={syncingVisibility}
                        onClick={() => void handleSyncVisibility()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 text-black font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:bg-amber-400 disabled:opacity-50"
                      >
                        {syncingVisibility ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        Mover e sincronizar arquivos
                      </button>
                    )}
                  </div>
                </div>

                {!visibilityStatus || visibilityStatus.items.length === 0 ? (
                  <p className="font-body text-sm text-light-ink-muted">
                    Nenhum arquivo de áudio vinculado às gravações desta música até o momento.
                  </p>
                ) : (
                  <div className="divide-y divide-graphite-border border border-graphite-border bg-graphite">
                    {visibilityStatus.items.map((item) => (
                      <div
                        key={item.recordingId}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-sm font-semibold text-light-ink">
                            {item.recordingTitle} ·{' '}
                            <span className="font-mono text-xs text-light-ink-muted">
                              {item.originalName}
                            </span>
                          </p>
                          <p className="font-mono text-[11px] text-light-ink-muted break-all">
                            Atual: {VISIBILITY_LABELS[item.currentVisibility]} ({item.relativePath})
                          </p>
                          {!item.aligned && (
                            <p className="font-mono text-[11px] text-amber-300 mt-0.5">
                              Esperado: {VISIBILITY_LABELS[item.expectedVisibility]} (
                              {item.expectedDirectory}/)
                            </p>
                          )}
                        </div>
                        <span
                          className={`font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-1 border shrink-0 ${
                            item.aligned
                              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                              : 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                          }`}
                        >
                          {item.aligned ? 'Alinhado' : 'Desalinhado'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* ABA C: GRAVAÇÕES E ISRC */}
            <div className={`flex flex-col gap-4 ${activeTab !== 'recordings' ? 'hidden' : ''}`}>
              {recordingsFeedback && (
                <div className="border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200 inline-flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {recordingsFeedback}
                </div>
              )}
              <RecordingsSection
                track={track}
                onTrackUpdated={async (msg) => {
                  setRecordingsFeedback(msg);
                  await loadAll(true);
                }}
              />
            </div>

            {/* ABA D: LANÇAMENTOS */}
            <div className={`flex flex-col gap-5 ${activeTab !== 'releases' ? 'hidden' : ''}`}>
              <div className="border border-graphite-border bg-graphite-elevated p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                    D. Lançamentos vinculados ({linkedReleases.length})
                  </h2>
                  <p className="font-body text-xs text-light-ink-muted mt-1">
                    Edite UPC/EAN, pré-save, smartlink e todos os metadados sem recriar o
                    lançamento.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateRelease((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-signal text-signal-ink font-mono text-[11px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showCreateRelease ? 'Fechar novo lançamento' : 'Novo lançamento'}
                </button>
              </div>

              {releasesGlobalMsg && (
                <div
                  className={`px-4 py-3 text-xs border ${
                    releasesGlobalMsg.ok
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                      : 'border-signal bg-signal/10 text-light-ink'
                  }`}
                >
                  {releasesGlobalMsg.text}
                </div>
              )}

              {/* Criar novo lançamento diretamente daqui */}
              {showCreateRelease && (
                <form
                  onSubmit={(e) => void handleCreateRelease(e)}
                  className="border border-signal/60 bg-graphite-elevated p-6 flex flex-col gap-4"
                >
                  <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-signal border-b border-graphite-border pb-2.5">
                    Criar novo lançamento para este projeto
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="flex flex-col gap-1.5 md:col-span-2">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Título *
                      </span>
                      <input
                        type="text"
                        required
                        value={newRelDraft.title}
                        onChange={(e) =>
                          setNewRelDraft((p) => ({...p, title: e.target.value}))
                        }
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Formato
                      </span>
                      <select
                        value={newRelDraft.releaseType}
                        onChange={(e) =>
                          setNewRelDraft((p) => ({
                            ...p,
                            releaseType: e.target.value as ReleaseType,
                          }))
                        }
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      >
                        {(Object.keys(RELEASE_TYPE_LABELS) as ReleaseType[]).map((k) => (
                          <option key={k} value={k}>
                            {RELEASE_TYPE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Status
                      </span>
                      <select
                        value={newRelDraft.status}
                        onChange={(e) =>
                          setNewRelDraft((p) => ({
                            ...p,
                            status: e.target.value as ReleaseStatus,
                          }))
                        }
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      >
                        {(Object.keys(RELEASE_STATUS_LABELS) as ReleaseStatus[]).map((k) => (
                          <option key={k} value={k}>
                            {RELEASE_STATUS_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Data de lançamento
                      </span>
                      <input
                        type="date"
                        value={newRelDraft.releaseDate}
                        onChange={(e) =>
                          setNewRelDraft((p) => ({...p, releaseDate: e.target.value}))
                        }
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        UPC/EAN
                      </span>
                      <input
                        type="text"
                        value={newRelDraft.upc}
                        onChange={(e) => setNewRelDraft((p) => ({...p, upc: e.target.value}))}
                        placeholder="Opcional"
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        URL de pré-save (presaveUrl)
                      </span>
                      <input
                        type="url"
                        value={newRelDraft.presaveUrl}
                        onChange={(e) =>
                          setNewRelDraft((p) => ({...p, presaveUrl: e.target.value}))
                        }
                        placeholder="https://..."
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Smartlink (smartlinkUrl)
                      </span>
                      <input
                        type="url"
                        value={newRelDraft.smartlinkUrl}
                        onChange={(e) =>
                          setNewRelDraft((p) => ({...p, smartlinkUrl: e.target.value}))
                        }
                        placeholder="https://..."
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Vincular gravação inicial
                      </span>
                      <select
                        value={linkRecordingId}
                        onChange={(e) => setLinkRecordingId(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      >
                        <option value="">Não vincular agora</option>
                        {track.recordings.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                            {r.isrc ? ` · ${r.isrc}` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Disco
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={linkDisc}
                        onChange={(e) => setLinkDisc(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Faixa
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={linkTrackNum}
                        onChange={(e) => setLinkTrackNum(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-graphite-border">
                    <button
                      type="button"
                      onClick={() => setShowCreateRelease(false)}
                      className="px-4 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={newRelBusy}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                    >
                      {newRelBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Criar lançamento
                    </button>
                  </div>
                </form>
              )}

              {/* Lista editável de cada lançamento vinculado */}
              {linkedReleases.length === 0 ? (
                <div className="border border-dashed border-graphite-border bg-graphite-elevated p-8 text-center">
                  <p className="font-body text-sm text-light-ink-muted">
                    Esta música ainda não possui nenhum lançamento vinculado.
                  </p>
                </div>
              ) : (
                linkedReleases.map((rel) => {
                  const draft = releaseDrafts[rel.id] ?? releaseToDraft(rel);
                  const base = releaseBaselines[rel.id];
                  const dirty = base ? JSON.stringify(base) !== JSON.stringify(draft) : false;
                  const saving = releaseSavingId === rel.id;
                  const fb = releaseFeedback[rel.id];
                  const linksFromTrack = track.recordings.flatMap((rec) =>
                    rec.releaseLinks
                      .filter((l) => l.releaseId === rel.id)
                      .map((l) => ({recording: rec, link: l}))
                  );

                  const setField = <K extends keyof ReleaseDraftState>(
                    key: K,
                    val: ReleaseDraftState[K]
                  ) => {
                    setReleaseDrafts((prev) => ({
                      ...prev,
                      [rel.id]: {...(prev[rel.id] ?? releaseToDraft(rel)), [key]: val},
                    }));
                  };

                  return (
                    <section
                      key={rel.id}
                      className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-border pb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {rel.coverAsset?.publicUrl && (
                            <img
                              src={rel.coverAsset.publicUrl}
                              alt={`Capa de ${rel.title}`}
                              className="w-11 h-11 object-cover border border-graphite-border shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-bold text-light-ink truncate">
                              {rel.title}
                            </h3>
                            <p className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                              Slug: {rel.slug} · {RELEASE_STATUS_LABELS[rel.status]}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {dirty && (
                            <span className="font-mono text-[10px] uppercase tracking-widest text-amber-300 border border-amber-500/40 bg-amber-950/30 px-2 py-1">
                              Alterações não salvas
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setCoverReleaseId(rel.id);
                              handleSelectTab('cover');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink hover:border-light-ink cursor-pointer"
                          >
                            <ImageIcon className="w-3 h-3" />
                            Gerenciar capa
                          </button>
                        </div>
                      </div>

                      {fb && (
                        <div
                          className={`px-4 py-2.5 text-xs border ${
                            fb.ok
                              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                              : 'border-signal bg-signal/10 text-light-ink'
                          }`}
                        >
                          {fb.text}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <label className="flex flex-col gap-1.5 md:col-span-2">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Título do lançamento *
                          </span>
                          <input
                            type="text"
                            value={draft.title}
                            onChange={(e) => setField('title', e.target.value)}
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Formato
                          </span>
                          <select
                            value={draft.releaseType}
                            onChange={(e) =>
                              setField('releaseType', e.target.value as ReleaseType)
                            }
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                          >
                            {(Object.keys(RELEASE_TYPE_LABELS) as ReleaseType[]).map((k) => (
                              <option key={k} value={k}>
                                {RELEASE_TYPE_LABELS[k]}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Status
                          </span>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setField('status', e.target.value as ReleaseStatus)
                            }
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                          >
                            {(Object.keys(RELEASE_STATUS_LABELS) as ReleaseStatus[]).map((k) => (
                              <option key={k} value={k}>
                                {RELEASE_STATUS_LABELS[k]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Data de lançamento
                          </span>
                          <input
                            type="date"
                            value={draft.releaseDate}
                            onChange={(e) => setField('releaseDate', e.target.value)}
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            UPC/EAN (pertence ao Release)
                          </span>
                          <input
                            type="text"
                            value={draft.upc}
                            onChange={(e) => setField('upc', e.target.value)}
                            placeholder="Deixe vazio para limpar"
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Número de catálogo
                          </span>
                          <input
                            type="text"
                            value={draft.catalogNumber}
                            onChange={(e) => setField('catalogNumber', e.target.value)}
                            placeholder="Ex.: AFL-001"
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Distribuidora
                          </span>
                          <input
                            type="text"
                            value={draft.distributorName}
                            onChange={(e) => setField('distributorName', e.target.value)}
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            URL de pré-save (presaveUrl)
                          </span>
                          <input
                            type="url"
                            value={draft.presaveUrl}
                            onChange={(e) => setField('presaveUrl', e.target.value)}
                            placeholder="https://... (vazio limpa)"
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Smartlink (smartlinkUrl)
                          </span>
                          <input
                            type="url"
                            value={draft.smartlinkUrl}
                            onChange={(e) => setField('smartlinkUrl', e.target.value)}
                            placeholder="https://... (vazio limpa)"
                            className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                          />
                        </label>
                      </div>

                      <SmartlinkExtractorPanel
                        releaseId={rel.id}
                        smartlinkUrl={draft.smartlinkUrl}
                        defaultTrackId={track.id}
                        onImported={async () => {
                          const fresh = await fetchCatalogTrackById(track.id, true);
                          setTrack(fresh);
                        }}
                      />

                      <label className="flex flex-col gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                          Descrição
                        </span>
                        <textarea
                          rows={2}
                          value={draft.description}
                          onChange={(e) => setField('description', e.target.value)}
                          className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                        />
                      </label>

                      <div className="flex flex-wrap gap-6">
                        <label className="inline-flex items-center gap-2 text-xs text-light-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.isFeatured}
                            onChange={(e) => setField('isFeatured', e.target.checked)}
                            className="accent-signal"
                          />
                          Destaque na página do projeto
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-light-ink cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.showCountdown}
                            onChange={(e) => setField('showCountdown', e.target.checked)}
                            className="accent-signal"
                          />
                          Exibir contagem regressiva
                        </label>
                      </div>

                      {/* Gravações desta música vinculadas a este lançamento */}
                      {linksFromTrack.length > 0 && (
                        <div className="border-t border-graphite-border pt-3 flex flex-col gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            Gravações vinculadas neste lançamento
                          </span>
                          <div className="flex flex-col gap-2">
                            {linksFromTrack.map(({recording, link}) => (
                              <div
                                key={link.id}
                                className="border border-graphite-border bg-graphite px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-mono text-light-ink">
                                  Disco {link.discNumber} · Faixa {link.trackNumber} —{' '}
                                  {recording.title}
                                  {recording.isrc ? ` · ISRC ${recording.isrc}` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUnlinkTarget({
                                      releaseId: rel.id,
                                      releaseTitle: rel.title,
                                      recordingId: recording.id,
                                      recordingTitle: recording.title,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                                >
                                  <Unlink className="w-3 h-3" />
                                  Desvincular
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-end pt-3 border-t border-graphite-border">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveRelease(rel.id)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                        >
                          {saving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          Salvar alterações
                        </button>
                      </div>
                    </section>
                  );
                })
              )}

              {/* Vincular a outro lançamento existente */}
              {unlinkedProjectReleases.length > 0 && track.recordings.length > 0 && (
                <form
                  onSubmit={(e) => void handleLinkExistingRelease(e)}
                  className="border border-graphite-border bg-graphite-elevated p-5 flex flex-col gap-3"
                >
                  <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-light-ink inline-flex items-center gap-2">
                    <Link2 className="w-3.5 h-3.5 text-signal" />
                    Vincular gravação a outro lançamento existente do projeto
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <label className="flex flex-col gap-1 md:col-span-4">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Lançamento
                      </span>
                      <select
                        value={linkExistingReleaseId}
                        onChange={(e) => setLinkExistingReleaseId(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      >
                        <option value="">Selecione...</option>
                        {unlinkedProjectReleases.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title} ({RELEASE_STATUS_LABELS[r.status]})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 md:col-span-4">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Gravação
                      </span>
                      <select
                        value={linkRecordingId}
                        onChange={(e) => setLinkRecordingId(e.target.value)}
                        className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                      >
                        <option value="">Selecione...</option>
                        {track.recordings.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                            {r.isrc ? ` · ${r.isrc}` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 md:col-span-1">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Disco
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={linkDisc}
                        onChange={(e) => setLinkDisc(e.target.value)}
                        className="bg-graphite border border-graphite-border px-2 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 md:col-span-1">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        Faixa
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={linkTrackNum}
                        onChange={(e) => setLinkTrackNum(e.target.value)}
                        className="bg-graphite border border-graphite-border px-2 py-2 text-sm font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={linkingBusy}
                      className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-signal text-signal-ink font-mono text-[11px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                    >
                      {linkingBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                      Vincular
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* ABA E: CAPA E MÍDIA */}
            <div className={`flex flex-col gap-5 ${activeTab !== 'cover' ? 'hidden' : ''}`}>
              <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
                <div className="border-b border-graphite-border pb-3">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                    E. Capa do lançamento (Release.coverAssetId)
                  </h2>
                  <p className="font-body text-xs text-light-ink-muted mt-1">
                    No catálogo, a capa oficial pertence exclusivamente ao lançamento (
                    <code className="font-mono text-light-ink">Release.coverAssetId</code>) e nunca
                    sobrescreve <code className="font-mono text-light-ink">Track.coverAssetId</code>.
                  </p>
                </div>

                {coverFeedback && (
                  <div
                    className={`px-4 py-3 text-xs border ${
                      coverFeedback.ok
                        ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                        : 'border-signal bg-signal/10 text-light-ink'
                    }`}
                  >
                    {coverFeedback.text}
                  </div>
                )}

                {linkedReleases.length === 0 ? (
                  <div className="border border-dashed border-graphite-border bg-graphite p-6 text-sm text-light-ink-muted">
                    Nenhum lançamento vinculado ainda. Crie ou vincule um lançamento na aba{' '}
                    <button
                      type="button"
                      onClick={() => handleSelectTab('releases')}
                      className="text-signal underline cursor-pointer"
                    >
                      D. Lançamentos
                    </button>{' '}
                    para gerenciar a capa oficial.
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {linkedReleases.length > 1 && (
                      <label className="flex flex-col gap-1.5 max-w-md">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                          Selecione o lançamento alvo
                        </span>
                        <select
                          value={selectedCoverRelease?.id ?? ''}
                          onChange={(e) => setCoverReleaseId(e.target.value)}
                          className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
                        >
                          {linkedReleases.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.title} ({RELEASE_STATUS_LABELS[r.status]})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {selectedCoverRelease && (
                      <>
                        <CoverPicker
                          value={currentCoverValue}
                          projectId={track.projectId}
                          projects={projects}
                          hasAudioContext={recordingsWithAudio.length > 0}
                          uploading={coverBusy}
                          extractingEmbedded={extractingCover}
                          onUploadFile={(file) => void handleCoverUpload(file)}
                          onSelectLibraryItem={(item) => void handleCoverSelectLibrary(item)}
                          onRemove={() => setCoverRemoveConfirm(selectedCoverRelease)}
                          helperText={`Editando capa do lançamento "${selectedCoverRelease.title}" (Release.coverAssetId).`}
                        />

                        {recordingsWithAudio.length > 0 && (
                          <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                              Extrair capa incorporada (APIC/ID3) do áudio vinculado
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {recordingsWithAudio.map((rec) => (
                                <button
                                  key={rec.id}
                                  type="button"
                                  disabled={extractingCover}
                                  onClick={() => void handleExtractCoverFromAudio(rec.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink hover:border-signal cursor-pointer disabled:opacity-50"
                                >
                                  {extractingCover ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <ImageIcon className="w-3 h-3 text-signal" />
                                  )}
                                  Extrair de: {rec.title}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </section>

              {/* Áudios vinculados */}
              <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-graphite-border pb-3">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-light-ink inline-flex items-center gap-2">
                    <FileAudio className="w-3.5 h-3.5 text-signal" />
                    Arquivos de áudio vinculados ({recordingsWithAudio.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('recordings')}
                    className="font-mono text-[10px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                  >
                    Substituir / enviar na aba C. Gravações
                  </button>
                </div>

                {recordingsWithAudio.length === 0 ? (
                  <p className="font-body text-sm text-light-ink-muted">
                    Nenhum áudio enviado para as gravações desta música.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {recordingsWithAudio.map((rec) => {
                      const vis = visibilityStatus?.items.find((i) => i.recordingId === rec.id);
                      return (
                        <div
                          key={rec.id}
                          className="border border-graphite-border bg-graphite p-4 flex flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-body text-sm font-semibold text-light-ink">
                              {rec.title}
                              {rec.isrc ? ` · ISRC ${rec.isrc}` : ''}
                            </span>
                            {vis && (
                              <span
                                className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border ${
                                  vis.currentVisibility === 'PUBLIC'
                                    ? 'border-emerald-500/40 text-emerald-300'
                                    : vis.currentVisibility === 'PRIVATE_DJ'
                                      ? 'border-amber-500/40 text-amber-300'
                                      : 'border-signal/50 text-light-ink'
                                }`}
                              >
                                {vis.currentVisibility === 'PUBLIC' ? (
                                  <Eye className="w-3 h-3" />
                                ) : (
                                  <Lock className="w-3 h-3" />
                                )}
                                {vis.currentVisibility}
                              </span>
                            )}
                          </div>
                          {vis && (
                            <p className="font-mono text-[11px] text-light-ink-muted break-all">
                              {vis.relativePath}
                            </p>
                          )}
                          <audio
                            controls
                            preload="none"
                            src={getRecordingAudioStreamUrl(rec.id)}
                            className="w-full h-9 mt-1"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* ABA F: PUBLICAÇÕES EXTERNAS */}
            <div className={activeTab !== 'publications' ? 'hidden' : ''}>
              <PublicationsSection
                track={track}
                releases={projectReleases}
                onTrackUpdated={async () => {
                  const fresh = await fetchCatalogTrackById(track.id, true);
                  setTrack(fresh);
                }}
              />
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={unlinkTarget !== null}
        title="Desvincular gravação do lançamento"
        description={`Remover "${unlinkTarget?.recordingTitle ?? ''}" do lançamento "${unlinkTarget?.releaseTitle ?? ''}"? Nenhum registro será excluído.`}
        confirmLabel="Desvincular"
        destructive={false}
        busy={unlinking}
        onConfirm={() => void handleConfirmUnlink()}
        onCancel={() => setUnlinkTarget(null)}
      />

      <ConfirmModal
        open={coverRemoveConfirm !== null}
        title="Remover capa do lançamento"
        description={`Desvincular a imagem de capa de "${coverRemoveConfirm?.title ?? ''}" (Release.coverAssetId)? O arquivo permanecerá salvo na biblioteca.`}
        confirmLabel="Remover capa"
        destructive={false}
        busy={coverBusy}
        onConfirm={() => void handleConfirmRemoveCover()}
        onCancel={() => setCoverRemoveConfirm(null)}
      />
    </AdminShell>
  );
}
