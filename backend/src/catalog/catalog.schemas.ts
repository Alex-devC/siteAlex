/**
 * Schemas Zod para validação de entrada dos endpoints REST do Catálogo Musical.
 * Etapa 2.1 — ALEX FABIANO LONGO Music Collective.
 */
import {z} from 'zod';
import {
  isValidIsrc,
  isValidIswc,
  normalizeIsrc,
  normalizeIswc,
} from './catalog.types.js';

const nullableTrimmedText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null));

const nullableHttpUrl = z
  .string()
  .trim()
  .max(1000)
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (v === undefined || v === null) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    {message: 'A URL externa deve usar protocolo http:// ou https://.'}
  );

const nullableIsoDate = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return null;
    return v;
  })
  .refine(
    (v) => {
      if (v === undefined || v === null) return true;
      return !Number.isNaN(Date.parse(v));
    },
    {message: 'Data inválida. Utilize formato ISO-8601 (ex.: 2026-12-25).'}
  );

const nullableIsrc = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return null;
    return normalizeIsrc(v);
  })
  .refine(
    (v) => v === undefined || v === null || isValidIsrc(v),
    {message: 'ISRC inválido. Esperado formato ISO 3901 (ex.: BRXXX2600001).'}
  );

const nullableIswc = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return null;
    return normalizeIswc(v);
  })
  .refine(
    (v) => v === undefined || v === null || isValidIswc(v),
    {message: 'ISWC inválido. Esperado formato ISO 15707 (ex.: T-123.456.789-0).'}
  );

const slugOptional = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9-]+$/, 'Slug deve conter apenas letras minúsculas, números e hífens.')
  .optional();

export const trackTypeEnum = z.enum(['PRIMARY', 'DERIVED']);
export const trackStatusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const contentAccessLevelEnum = z.enum(['PUBLIC', 'DJ_ONLY', 'RESTRICTED']);
export const recordingStatusEnum = z.enum(['DRAFT', 'MASTERED', 'RELEASED', 'ARCHIVED']);
export const releaseTypeEnum = z.enum(['SINGLE', 'EP', 'ALBUM', 'REMIX_PACK', 'OTHER']);
export const releaseStatusEnum = z.enum(['DRAFT', 'UPCOMING', 'RELEASED', 'ARCHIVED']);
export const publicationTypeEnum = z.enum([
  'STREAMING',
  'DIRECT_RELEASE',
  'EXCLUSIVE',
  'PRE_SAVE',
  'PREVIEW',
  'VIDEO',
  'DOWNLOAD',
  'OTHER',
]);
export const publicationStatusEnum = z.enum([
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'TAKEN_DOWN',
  'ARCHIVED',
]);
export const contributorRoleEnum = z.enum([
  'PRIMARY_ARTIST',
  'FEATURED_ARTIST',
  'REMIXER',
  'PRODUCER',
  'CO_PRODUCER',
  'COMPOSER',
  'LYRICIST',
  'VOCALIST',
  'INSTRUMENTALIST',
  'ENGINEER',
  'OTHER',
]);

// --- VersionType ---
export const createVersionTypeSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do tipo de versão.').max(80),
  slug: slugOptional,
  description: nullableTrimmedText(500),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const updateVersionTypeSchema = createVersionTypeSchema.partial();

// --- ExternalPlatform ---
export const createExternalPlatformSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da plataforma.').max(80),
  slug: slugOptional,
  category: nullableTrimmedText(40),
  baseUrl: nullableHttpUrl,
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const updateExternalPlatformSchema = createExternalPlatformSchema.partial();

// --- Artist ---
export const createArtistSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do artista.').max(140),
  slug: slugOptional,
  notes: nullableTrimmedText(1000),
});

export const updateArtistSchema = createArtistSchema.partial();

// --- MusicalWork ---
export const createMusicalWorkSchema = z.object({
  title: z.string().trim().min(1, 'Informe o título da composição.').max(200),
  iswc: nullableIswc,
  description: nullableTrimmedText(2000),
  notes: nullableTrimmedText(2000),
});

export const updateMusicalWorkSchema = createMusicalWorkSchema.partial();

// --- Contributor ---
export const addContributorSchema = z.object({
  artistId: z.string().trim().min(1, 'Informe o artista.'),
  role: contributorRoleEnum.default('FEATURED_ARTIST'),
  roleLabel: nullableTrimmedText(80),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

// --- Track (Música Principal e Versão Derivada) ---
export const createTrackSchema = z
  .object({
    projectId: z.string().trim().min(1, 'Informe o projeto musical.'),
    workId: z.string().trim().min(1).nullable().optional(),
    trackType: trackTypeEnum,
    parentTrackId: z.string().trim().min(1).nullable().optional(),
    versionTypeId: z.string().trim().min(1).nullable().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    title: z.string().trim().min(1, 'Informe o título da música ou versão.').max(200),
    versionLabel: nullableTrimmedText(120),
    description: nullableTrimmedText(2000),
    durationSeconds: z.number().int().min(0).max(86400).nullable().optional(),
    releaseDate: nullableIsoDate,
    status: trackStatusEnum.default('DRAFT'),
    accessLevel: contentAccessLevelEnum.default('RESTRICTED'),
    allowLocalPlayback: z.boolean().default(false),
    allowDownload: z.boolean().default(false),
    audioAssetId: z.string().trim().min(1).nullable().optional(),
    previewAudioAssetId: z.string().trim().min(1).nullable().optional(),
    publicDownloadAssetId: z.string().trim().min(1).nullable().optional(),
    coverAssetId: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.trackType === 'DERIVED' && !data.parentTrackId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['parentTrackId'],
        message: 'Uma versão derivada precisa estar vinculada a uma música principal.',
      });
    }
    if (data.trackType === 'PRIMARY' && data.parentTrackId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['parentTrackId'],
        message: 'Uma música principal não pode possuir uma música-mãe.',
      });
    }
  });

export const updateTrackSchema = z.object({
  projectId: z.string().trim().min(1).optional(),
  workId: z.string().trim().min(1).nullable().optional(),
  trackType: trackTypeEnum.optional(),
  parentTrackId: z.string().trim().min(1).nullable().optional(),
  versionTypeId: z.string().trim().min(1).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  versionLabel: nullableTrimmedText(120),
  description: nullableTrimmedText(2000),
  durationSeconds: z.number().int().min(0).max(86400).nullable().optional(),
  releaseDate: nullableIsoDate,
  status: trackStatusEnum.optional(),
  accessLevel: contentAccessLevelEnum.optional(),
  allowLocalPlayback: z.boolean().optional(),
  allowDownload: z.boolean().optional(),
  audioAssetId: z.string().trim().min(1).nullable().optional(),
  previewAudioAssetId: z.string().trim().min(1).nullable().optional(),
  publicDownloadAssetId: z.string().trim().min(1).nullable().optional(),
  coverAssetId: z.string().trim().min(1).nullable().optional(),
});

// --- Recording (Fonograma / ISRC) ---
export const createRecordingSchema = z.object({
  trackId: z.string().trim().min(1, 'Informe a música ou versão da gravação.'),
  workId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(1, 'Informe o título da gravação.').max(200),
  isrc: nullableIsrc,
  durationSeconds: z.number().int().min(0).max(86400).nullable().optional(),
  recordedAt: nullableIsoDate,
  audioAssetId: z.string().trim().min(1).nullable().optional(),
  status: recordingStatusEnum.default('DRAFT'),
  notes: nullableTrimmedText(2000),
});

export const updateRecordingSchema = createRecordingSchema.partial();

// --- Release ---
export const createReleaseSchema = z.object({
  projectId: z.string().trim().min(1, 'Informe o projeto musical.'),
  slug: slugOptional,
  title: z.string().trim().min(1, 'Informe o título do lançamento.').max(200),
  releaseType: releaseTypeEnum.nullable().optional(),
  status: releaseStatusEnum.default('DRAFT'),
  isFeatured: z.boolean().optional(),
  releaseDate: nullableIsoDate,
  showCountdown: z.boolean().optional(),
  upc: nullableTrimmedText(32),
  catalogNumber: nullableTrimmedText(60),
  distributorName: nullableTrimmedText(120),
  description: nullableTrimmedText(2000),
  presaveUrl: nullableHttpUrl,
  smartlinkUrl: nullableHttpUrl,
  coverAssetId: z.string().trim().min(1).nullable().optional(),
});

export const updateReleaseSchema = createReleaseSchema.partial();

export const linkReleaseRecordingSchema = z.object({
  recordingId: z.string().trim().min(1, 'Informe a gravação (fonograma).'),
  discNumber: z.number().int().min(1).max(99).default(1),
  trackNumber: z.number().int().min(1).max(999).default(1),
});

// --- ExternalPublication ---
export const createExternalPublicationSchema = z.object({
  trackId: z.string().trim().min(1, 'Informe a música ou versão correspondente.'),
  recordingId: z.string().trim().min(1).nullable().optional(),
  releaseId: z.string().trim().min(1).nullable().optional(),
  platformId: z.string().trim().min(1, 'Informe a plataforma externa.'),
  distributorName: nullableTrimmedText(120),
  publicationType: publicationTypeEnum.default('STREAMING'),
  externalUrl: nullableHttpUrl,
  externalId: nullableTrimmedText(160),
  publishedAt: nullableIsoDate,
  status: publicationStatusEnum.default('DRAFT'),
  notes: nullableTrimmedText(1000),
});

export const updateExternalPublicationSchema = createExternalPublicationSchema.partial();

// --- Fluxo integrado: Cadastrar e publicar música ---
const stagingIdSchema = z
  .string()
  .trim()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'Identificador temporário inválido.'
  );

export const integratedPublishSchema = z.object({
  track: z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('existing'),
      trackId: z.string().trim().min(1, 'Selecione a música ou versão existente.'),
      title: z.string().trim().min(1, 'Informe o título da música ou versão.').max(200).optional(),
      description: nullableTrimmedText(2000),
      status: trackStatusEnum.optional(),
      accessLevel: contentAccessLevelEnum.optional(),
      allowLocalPlayback: z.boolean().optional(),
      allowDownload: z.boolean().optional(),
    }),
    z.object({
      mode: z.literal('create'),
      projectId: z.string().trim().min(1, 'Selecione o projeto musical.'),
      workId: z.string().trim().min(1).nullable().optional(),
      trackType: trackTypeEnum.default('PRIMARY'),
      parentTrackId: z.string().trim().min(1).nullable().optional(),
      versionTypeId: z.string().trim().min(1).nullable().optional(),
      sortOrder: z.number().int().min(0).max(9999).optional(),
      title: z.string().trim().min(1, 'Informe o título da música ou versão.').max(200),
      versionLabel: nullableTrimmedText(120),
      description: nullableTrimmedText(2000),
      releaseDate: nullableIsoDate,
      status: trackStatusEnum.default('DRAFT'),
      accessLevel: contentAccessLevelEnum.default('RESTRICTED'),
      allowLocalPlayback: z.boolean().default(false),
      allowDownload: z.boolean().default(false),
    }),
  ]),
  audio: z
    .object({
      stagingId: stagingIdSchema.nullable().optional(),
      overwrite: z.boolean().optional(),
    })
    .optional(),
  recording: z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('skip'),
    }),
    z.object({
      mode: z.literal('existing'),
      recordingId: z.string().trim().min(1, 'Selecione a gravação existente.'),
      title: z.string().trim().min(1, 'Informe o título da gravação.').max(200).optional(),
      isrc: nullableIsrc,
      recordedAt: nullableIsoDate,
      status: recordingStatusEnum.optional(),
      notes: nullableTrimmedText(2000),
    }),
    z.object({
      mode: z.literal('create'),
      title: z.string().trim().min(1, 'Informe o título da gravação.').max(200),
      isrc: nullableIsrc,
      recordedAt: nullableIsoDate,
      status: recordingStatusEnum.default('DRAFT'),
      notes: nullableTrimmedText(2000),
    }),
  ]),
  cover: z
    .discriminatedUnion('mode', [
      z.object({mode: z.literal('none')}),
      z.object({
        mode: z.literal('staged'),
        stagingId: stagingIdSchema,
        overwrite: z.boolean().optional(),
      }),
      z.object({
        mode: z.literal('library'),
        mediaAssetId: z.string().trim().min(1, 'Selecione uma imagem da biblioteca.'),
      }),
    ])
    .default({mode: 'none'}),
  release: z.discriminatedUnion('mode', [
    z.object({mode: z.literal('skip')}),
    z.object({
      mode: z.literal('existing'),
      releaseId: z.string().trim().min(1, 'Selecione o lançamento existente.'),
      discNumber: z.number().int().min(1).max(99).default(1),
      trackNumber: z.number().int().min(1).max(999).default(1),
      replaceCover: z.boolean().optional(),
      title: z.string().trim().min(1, 'Informe o título do lançamento.').max(200).optional(),
      releaseType: releaseTypeEnum.nullable().optional(),
      status: releaseStatusEnum.optional(),
      isFeatured: z.boolean().optional(),
      releaseDate: nullableIsoDate,
      showCountdown: z.boolean().optional(),
      upc: nullableTrimmedText(32),
      catalogNumber: nullableTrimmedText(60),
      distributorName: nullableTrimmedText(120),
      description: nullableTrimmedText(2000),
      presaveUrl: nullableHttpUrl,
      smartlinkUrl: nullableHttpUrl,
    }),
    z.object({
      mode: z.literal('create'),
      slug: slugOptional,
      title: z.string().trim().min(1, 'Informe o título do lançamento.').max(200),
      releaseType: releaseTypeEnum.default('SINGLE'),
      status: releaseStatusEnum.default('DRAFT'),
      isFeatured: z.boolean().default(false),
      releaseDate: nullableIsoDate,
      showCountdown: z.boolean().default(false),
      upc: nullableTrimmedText(32),
      catalogNumber: nullableTrimmedText(60),
      distributorName: nullableTrimmedText(120),
      description: nullableTrimmedText(2000),
      presaveUrl: nullableHttpUrl,
      smartlinkUrl: nullableHttpUrl,
      discNumber: z.number().int().min(1).max(99).default(1),
      trackNumber: z.number().int().min(1).max(999).default(1),
      extraRecordingIds: z.array(z.string().trim().min(1)).max(100).optional(),
    }),
  ]),
});

export type IntegratedPublishInput = z.infer<typeof integratedPublishSchema>;

export const applyDurationSchema = z.object({
  onlyIfNull: z.boolean().default(true),
  applyToTrack: z.boolean().default(true),
  applyToRecording: z.boolean().default(true),
  applyToMediaAsset: z.boolean().default(true),
});

export const extractCoverSchema = z.object({
  releaseId: z.string().trim().min(1).optional(),
  overwrite: z.boolean().default(false),
});

// --- Extrator automático de plataformas do Smartlink ---
export const extractSmartlinkSchema = z.object({
  url: nullableHttpUrl,
});

export const importSmartlinkPublicationsSchema = z.object({
  trackId: z.string().trim().min(1).optional(),
  recordingId: z.string().trim().min(1).nullable().optional(),
  distributorName: nullableTrimmedText(120),
  items: z
    .array(
      z.object({
        platformId: z.string().trim().min(1).nullable().optional(),
        platformSlug: z.string().trim().min(1).max(80),
        platformName: z.string().trim().min(1).max(80),
        category: z.string().trim().max(40).optional(),
        sortOrder: z.number().int().min(0).max(999).optional(),
        externalUrl: z
          .string()
          .trim()
          .url('Informe uma URL externa válida.')
          .max(2048)
          .refine(
            (v) => v.startsWith('http://') || v.startsWith('https://'),
            'A URL deve usar http:// ou https://.'
          ),
        existingPublicationId: z.string().trim().min(1).nullable().optional(),
        status: publicationStatusEnum.default('PUBLISHED'),
      })
    )
    .min(1, 'Selecione ao menos uma plataforma para salvar.')
    .max(30),
});

