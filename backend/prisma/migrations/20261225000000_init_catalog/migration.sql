-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "HomeCardVariant" AS ENUM ('FULL_SPLIT_DARK', 'POSTER_VERTICAL', 'PLAYFUL_WIDE', 'ZINE_SPREAD');

-- CreateEnum
CREATE TYPE "SonicLayout" AS ENUM ('STACKED', 'GRID_2X2');

-- CreateEnum
CREATE TYPE "WaveformVariant" AS ENUM ('BARS', 'ORGANIC', 'MELODY', 'PUNK');

-- CreateEnum
CREATE TYPE "RadiusScale" AS ENUM ('SHARP', 'SOFT', 'ROUNDED');

-- CreateEnum
CREATE TYPE "BorderWeight" AS ENUM ('THIN', 'BOLD');

-- CreateEnum
CREATE TYPE "ProjectAssetSlot" AS ENUM ('CARD_COVER', 'CARD_LOGO', 'CARD_BG', 'HERO_LOGO', 'HERO_VISUAL', 'ABOUT_VISUAL', 'RELEASE_COVER');

-- CreateEnum
CREATE TYPE "StreamingPlatform" AS ENUM ('SPOTIFY', 'APPLE_MUSIC', 'YOUTUBE_MUSIC', 'AMAZON_MUSIC', 'DEEZER', 'TIDAL');

-- CreateEnum
CREATE TYPE "ReleaseType" AS ENUM ('SINGLE', 'EP', 'ALBUM', 'REMIX_PACK', 'OTHER');

-- CreateEnum
CREATE TYPE "ReleaseStatus" AS ENUM ('DRAFT', 'UPCOMING', 'RELEASED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TrackType" AS ENUM ('PRIMARY', 'DERIVED');

-- CreateEnum
CREATE TYPE "TrackStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ContentAccessLevel" AS ENUM ('PUBLIC', 'DJ_ONLY', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "RecordingStatus" AS ENUM ('DRAFT', 'MASTERED', 'RELEASED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PublicationType" AS ENUM ('STREAMING', 'DIRECT_RELEASE', 'EXCLUSIVE', 'PRE_SAVE', 'PREVIEW', 'VIDEO', 'DOWNLOAD', 'OTHER');

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'TAKEN_DOWN', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ContributorRole" AS ENUM ('PRIMARY_ARTIST', 'FEATURED_ARTIST', 'REMIXER', 'PRODUCER', 'CO_PRODUCER', 'COMPOSER', 'LYRICIST', 'VOCALIST', 'INSTRUMENTALIST', 'ENGINEER', 'OTHER');

-- CreateEnum
CREATE TYPE "MediaCategory" AS ENUM ('IMAGENS', 'FOTOS', 'MUSICAS', 'PREVIEWS', 'DJ_NETWORK', 'DOCUMENTOS', 'OUTROS');

-- CreateEnum
CREATE TYPE "DjSubcategory" AS ENUM ('STEMS', 'INSTRUMENTAIS', 'VOCAIS', 'REMIXES', 'PROMOCIONAIS');

-- CreateEnum
CREATE TYPE "MediaVisibility" AS ENUM ('PUBLIC', 'PRIVATE_DJ', 'ADMIN_ONLY');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'DJ_MEMBER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "DjRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "CollectiveSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "brandName" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "heroKicker" TEXT NOT NULL,
    "heroTitle" TEXT NOT NULL,
    "heroDescription" TEXT NOT NULL,
    "heroBadgeLeft" TEXT,
    "heroBadgeRight" TEXT,
    "heroImageId" TEXT,
    "aboutKicker" TEXT NOT NULL,
    "aboutTitle" TEXT NOT NULL,
    "aboutDescription" TEXT NOT NULL,
    "aboutTagLeft" TEXT,
    "aboutTagRight" TEXT,
    "footerCopyright" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CollectiveSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "projectCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pageTitle" TEXT NOT NULL,
    "tagline" TEXT NOT NULL,
    "homeCardVariant" "HomeCardVariant" NOT NULL DEFAULT 'FULL_SPLIT_DARK',
    "aboutBadge" TEXT NOT NULL,
    "aboutHeadline" TEXT NOT NULL,
    "aboutDescription" TEXT NOT NULL,
    "aboutMetaLeft" TEXT,
    "aboutMetaRight" TEXT,
    "aboutCardLabel" TEXT,
    "aboutCardSublabel" TEXT,
    "sonicKicker" TEXT NOT NULL,
    "sonicTitle" TEXT NOT NULL,
    "sonicCardLabel" TEXT NOT NULL,
    "sonicSignatureLabel" TEXT NOT NULL,
    "sonicLayout" "SonicLayout" NOT NULL DEFAULT 'GRID_2X2',
    "musicalStylesSummary" TEXT,
    "languagesSummary" TEXT,
    "catalogDescription" TEXT,
    "downloadPublicDesc" TEXT,
    "downloadRestrictedDesc" TEXT,
    "smartlinkUrl" TEXT,
    "smartlinkLabel" TEXT,
    "djNetworkDescription" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'DRAFT',
    "isVisibleOnHome" BOOLEAN NOT NULL DEFAULT false,
    "showUpcomingSection" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectTheme" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "waveformVariant" "WaveformVariant" NOT NULL DEFAULT 'BARS',
    "radiusScale" "RadiusScale" NOT NULL DEFAULT 'SHARP',
    "borderWeight" "BorderWeight" NOT NULL DEFAULT 'THIN',
    "headerStyle" TEXT NOT NULL DEFAULT 'default',
    "tokensJson" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectTheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectSonicPillar" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "indexLabel" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "value" TEXT,

    CONSTRAINT "ProjectSonicPillar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectAsset" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "mediaAssetId" TEXT NOT NULL,
    "slot" "ProjectAssetSlot" NOT NULL,
    "altText" TEXT NOT NULL,
    "captionLeft" TEXT,
    "captionRight" TEXT,
    "isProvisional" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectStreamingLink" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "platform" "StreamingPlatform" NOT NULL,
    "url" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProjectStreamingLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Artist" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Artist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MusicalWork" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "iswc" TEXT,
    "description" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MusicalWork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MusicalWorkContributor" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "artistId" TEXT NOT NULL,
    "role" "ContributorRole" NOT NULL DEFAULT 'COMPOSER',
    "roleLabel" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MusicalWorkContributor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VersionType" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VersionType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Release" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "releaseType" "ReleaseType",
    "status" "ReleaseStatus" NOT NULL DEFAULT 'DRAFT',
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "releaseDate" TIMESTAMP(3),
    "showCountdown" BOOLEAN NOT NULL DEFAULT false,
    "upc" TEXT,
    "catalogNumber" TEXT,
    "distributorName" TEXT,
    "description" TEXT,
    "presaveUrl" TEXT,
    "smartlinkUrl" TEXT,
    "coverAssetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Release_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Track" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workId" TEXT,
    "trackType" "TrackType" NOT NULL,
    "parentTrackId" TEXT,
    "versionTypeId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL,
    "versionLabel" TEXT,
    "description" TEXT,
    "durationSeconds" INTEGER,
    "releaseDate" TIMESTAMP(3),
    "status" "TrackStatus" NOT NULL DEFAULT 'DRAFT',
    "accessLevel" "ContentAccessLevel" NOT NULL DEFAULT 'RESTRICTED',
    "allowLocalPlayback" BOOLEAN NOT NULL DEFAULT false,
    "allowDownload" BOOLEAN NOT NULL DEFAULT false,
    "audioAssetId" TEXT,
    "previewAudioAssetId" TEXT,
    "publicDownloadAssetId" TEXT,
    "coverAssetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Track_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackContributor" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "artistId" TEXT NOT NULL,
    "role" "ContributorRole" NOT NULL DEFAULT 'FEATURED_ARTIST',
    "roleLabel" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackContributor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recording" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "workId" TEXT,
    "title" TEXT NOT NULL,
    "isrc" TEXT,
    "durationSeconds" INTEGER,
    "recordedAt" TIMESTAMP(3),
    "audioAssetId" TEXT,
    "status" "RecordingStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Recording_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReleaseRecording" (
    "id" TEXT NOT NULL,
    "releaseId" TEXT NOT NULL,
    "recordingId" TEXT NOT NULL,
    "discNumber" INTEGER NOT NULL DEFAULT 1,
    "trackNumber" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReleaseRecording_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalPlatform" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "baseUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalPlatform_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalPublication" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "recordingId" TEXT,
    "releaseId" TEXT,
    "platformId" TEXT NOT NULL,
    "distributorName" TEXT,
    "publicationType" "PublicationType" NOT NULL DEFAULT 'STREAMING',
    "externalUrl" TEXT,
    "externalId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalPublication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storedFileName" TEXT NOT NULL,
    "category" "MediaCategory" NOT NULL,
    "djSubcategory" "DjSubcategory",
    "projectId" TEXT,
    "relativePath" TEXT NOT NULL,
    "extension" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "visibility" "MediaVisibility" NOT NULL DEFAULT 'ADMIN_ONLY',
    "isProvisional" BOOLEAN NOT NULL DEFAULT false,
    "width" INTEGER,
    "height" INTEGER,
    "durationSeconds" INTEGER,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DjExclusiveAsset" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "releaseId" TEXT,
    "trackId" TEXT,
    "mediaAssetId" TEXT NOT NULL,
    "category" "DjSubcategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "downloadCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DjExclusiveAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'DJ_MEMBER',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "djArtistName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DjAccessRequest" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "djName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "portfolioUrl" TEXT,
    "message" TEXT,
    "status" "DjRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DjAccessRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DjInvitationToken" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DjInvitationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadataJson" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Project_slug_key" ON "Project"("slug");

-- CreateIndex
CREATE INDEX "Project_status_isVisibleOnHome_displayOrder_idx" ON "Project"("status", "isVisibleOnHome", "displayOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectTheme_projectId_key" ON "ProjectTheme"("projectId");

-- CreateIndex
CREATE INDEX "ProjectSonicPillar_projectId_sortOrder_idx" ON "ProjectSonicPillar"("projectId", "sortOrder");

-- CreateIndex
CREATE INDEX "ProjectAsset_mediaAssetId_idx" ON "ProjectAsset"("mediaAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectAsset_projectId_slot_key" ON "ProjectAsset"("projectId", "slot");

-- CreateIndex
CREATE INDEX "ProjectStreamingLink_projectId_sortOrder_idx" ON "ProjectStreamingLink"("projectId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectStreamingLink_projectId_platform_key" ON "ProjectStreamingLink"("projectId", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "Artist_slug_key" ON "Artist"("slug");

-- CreateIndex
CREATE INDEX "Artist_name_idx" ON "Artist"("name");

-- CreateIndex
CREATE UNIQUE INDEX "MusicalWork_iswc_key" ON "MusicalWork"("iswc");

-- CreateIndex
CREATE INDEX "MusicalWork_title_idx" ON "MusicalWork"("title");

-- CreateIndex
CREATE INDEX "MusicalWorkContributor_artistId_idx" ON "MusicalWorkContributor"("artistId");

-- CreateIndex
CREATE UNIQUE INDEX "MusicalWorkContributor_workId_artistId_role_key" ON "MusicalWorkContributor"("workId", "artistId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "VersionType_slug_key" ON "VersionType"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "VersionType_name_key" ON "VersionType"("name");

-- CreateIndex
CREATE INDEX "VersionType_isActive_sortOrder_idx" ON "VersionType"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Release_upc_key" ON "Release"("upc");

-- CreateIndex
CREATE INDEX "Release_projectId_status_isFeatured_idx" ON "Release"("projectId", "status", "isFeatured");

-- CreateIndex
CREATE UNIQUE INDEX "Release_projectId_slug_key" ON "Release"("projectId", "slug");

-- CreateIndex
CREATE INDEX "Track_projectId_trackType_status_idx" ON "Track"("projectId", "trackType", "status");

-- CreateIndex
CREATE INDEX "Track_parentTrackId_sortOrder_idx" ON "Track"("parentTrackId", "sortOrder");

-- CreateIndex
CREATE INDEX "Track_workId_idx" ON "Track"("workId");

-- CreateIndex
CREATE INDEX "Track_versionTypeId_idx" ON "Track"("versionTypeId");

-- CreateIndex
CREATE INDEX "Track_accessLevel_status_idx" ON "Track"("accessLevel", "status");

-- CreateIndex
CREATE INDEX "Track_title_idx" ON "Track"("title");

-- CreateIndex
CREATE INDEX "TrackContributor_artistId_idx" ON "TrackContributor"("artistId");

-- CreateIndex
CREATE UNIQUE INDEX "TrackContributor_trackId_artistId_role_key" ON "TrackContributor"("trackId", "artistId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Recording_isrc_key" ON "Recording"("isrc");

-- CreateIndex
CREATE INDEX "Recording_trackId_idx" ON "Recording"("trackId");

-- CreateIndex
CREATE INDEX "Recording_workId_idx" ON "Recording"("workId");

-- CreateIndex
CREATE INDEX "Recording_status_idx" ON "Recording"("status");

-- CreateIndex
CREATE INDEX "ReleaseRecording_recordingId_idx" ON "ReleaseRecording"("recordingId");

-- CreateIndex
CREATE UNIQUE INDEX "ReleaseRecording_releaseId_recordingId_key" ON "ReleaseRecording"("releaseId", "recordingId");

-- CreateIndex
CREATE UNIQUE INDEX "ReleaseRecording_releaseId_discNumber_trackNumber_key" ON "ReleaseRecording"("releaseId", "discNumber", "trackNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalPlatform_slug_key" ON "ExternalPlatform"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalPlatform_name_key" ON "ExternalPlatform"("name");

-- CreateIndex
CREATE INDEX "ExternalPlatform_isActive_sortOrder_idx" ON "ExternalPlatform"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "ExternalPublication_trackId_status_idx" ON "ExternalPublication"("trackId", "status");

-- CreateIndex
CREATE INDEX "ExternalPublication_trackId_platformId_idx" ON "ExternalPublication"("trackId", "platformId");

-- CreateIndex
CREATE INDEX "ExternalPublication_platformId_status_idx" ON "ExternalPublication"("platformId", "status");

-- CreateIndex
CREATE INDEX "ExternalPublication_recordingId_idx" ON "ExternalPublication"("recordingId");

-- CreateIndex
CREATE INDEX "ExternalPublication_releaseId_idx" ON "ExternalPublication"("releaseId");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_relativePath_key" ON "MediaAsset"("relativePath");

-- CreateIndex
CREATE INDEX "MediaAsset_category_djSubcategory_idx" ON "MediaAsset"("category", "djSubcategory");

-- CreateIndex
CREATE INDEX "MediaAsset_projectId_idx" ON "MediaAsset"("projectId");

-- CreateIndex
CREATE INDEX "MediaAsset_visibility_idx" ON "MediaAsset"("visibility");

-- CreateIndex
CREATE INDEX "MediaAsset_extension_idx" ON "MediaAsset"("extension");

-- CreateIndex
CREATE INDEX "MediaAsset_originalName_idx" ON "MediaAsset"("originalName");

-- CreateIndex
CREATE INDEX "DjExclusiveAsset_projectId_category_isActive_idx" ON "DjExclusiveAsset"("projectId", "category", "isActive");

-- CreateIndex
CREATE INDEX "DjExclusiveAsset_mediaAssetId_idx" ON "DjExclusiveAsset"("mediaAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_status_idx" ON "User"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "UserSession_tokenHash_key" ON "UserSession"("tokenHash");

-- CreateIndex
CREATE INDEX "UserSession_userId_idx" ON "UserSession"("userId");

-- CreateIndex
CREATE INDEX "UserSession_expiresAt_idx" ON "UserSession"("expiresAt");

-- CreateIndex
CREATE INDEX "DjAccessRequest_status_createdAt_idx" ON "DjAccessRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DjAccessRequest_email_idx" ON "DjAccessRequest"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DjInvitationToken_requestId_key" ON "DjInvitationToken"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "DjInvitationToken_tokenHash_key" ON "DjInvitationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "DjInvitationToken_email_idx" ON "DjInvitationToken"("email");

-- CreateIndex
CREATE INDEX "DjInvitationToken_expiresAt_idx" ON "DjInvitationToken"("expiresAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- AddForeignKey
ALTER TABLE "CollectiveSettings" ADD CONSTRAINT "CollectiveSettings_heroImageId_fkey" FOREIGN KEY ("heroImageId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectTheme" ADD CONSTRAINT "ProjectTheme_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSonicPillar" ADD CONSTRAINT "ProjectSonicPillar_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAsset" ADD CONSTRAINT "ProjectAsset_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAsset" ADD CONSTRAINT "ProjectAsset_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectStreamingLink" ADD CONSTRAINT "ProjectStreamingLink_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MusicalWorkContributor" ADD CONSTRAINT "MusicalWorkContributor_workId_fkey" FOREIGN KEY ("workId") REFERENCES "MusicalWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MusicalWorkContributor" ADD CONSTRAINT "MusicalWorkContributor_artistId_fkey" FOREIGN KEY ("artistId") REFERENCES "Artist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Release" ADD CONSTRAINT "Release_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Release" ADD CONSTRAINT "Release_coverAssetId_fkey" FOREIGN KEY ("coverAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_workId_fkey" FOREIGN KEY ("workId") REFERENCES "MusicalWork"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_parentTrackId_fkey" FOREIGN KEY ("parentTrackId") REFERENCES "Track"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_versionTypeId_fkey" FOREIGN KEY ("versionTypeId") REFERENCES "VersionType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_audioAssetId_fkey" FOREIGN KEY ("audioAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_previewAudioAssetId_fkey" FOREIGN KEY ("previewAudioAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_publicDownloadAssetId_fkey" FOREIGN KEY ("publicDownloadAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Track" ADD CONSTRAINT "Track_coverAssetId_fkey" FOREIGN KEY ("coverAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackContributor" ADD CONSTRAINT "TrackContributor_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackContributor" ADD CONSTRAINT "TrackContributor_artistId_fkey" FOREIGN KEY ("artistId") REFERENCES "Artist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recording" ADD CONSTRAINT "Recording_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recording" ADD CONSTRAINT "Recording_workId_fkey" FOREIGN KEY ("workId") REFERENCES "MusicalWork"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recording" ADD CONSTRAINT "Recording_audioAssetId_fkey" FOREIGN KEY ("audioAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReleaseRecording" ADD CONSTRAINT "ReleaseRecording_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "Release"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReleaseRecording" ADD CONSTRAINT "ReleaseRecording_recordingId_fkey" FOREIGN KEY ("recordingId") REFERENCES "Recording"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalPublication" ADD CONSTRAINT "ExternalPublication_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalPublication" ADD CONSTRAINT "ExternalPublication_recordingId_fkey" FOREIGN KEY ("recordingId") REFERENCES "Recording"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalPublication" ADD CONSTRAINT "ExternalPublication_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "Release"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalPublication" ADD CONSTRAINT "ExternalPublication_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "ExternalPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjExclusiveAsset" ADD CONSTRAINT "DjExclusiveAsset_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjExclusiveAsset" ADD CONSTRAINT "DjExclusiveAsset_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "Release"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjExclusiveAsset" ADD CONSTRAINT "DjExclusiveAsset_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjExclusiveAsset" ADD CONSTRAINT "DjExclusiveAsset_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSession" ADD CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjAccessRequest" ADD CONSTRAINT "DjAccessRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjInvitationToken" ADD CONSTRAINT "DjInvitationToken_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "DjAccessRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjInvitationToken" ADD CONSTRAINT "DjInvitationToken_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- REGRAS DE INTEGRIDADE DE DOMÍNIO — CATÁLOGO MUSICAL (PostgreSQL)
-- -----------------------------------------------------------------------------

-- Impede auto-referência (uma música não pode ser música-mãe de si mesma)
ALTER TABLE "Track"
  ADD CONSTRAINT "Track_no_self_parent_chk"
  CHECK ("parentTrackId" IS NULL OR "parentTrackId" <> "id");

-- Garante coerência entre trackType e parentTrackId:
-- PRIMARY  => parentTrackId IS NULL
-- DERIVED  => parentTrackId IS NOT NULL
ALTER TABLE "Track"
  ADD CONSTRAINT "Track_hierarchy_type_chk"
  CHECK (
    ("trackType" = 'PRIMARY' AND "parentTrackId" IS NULL)
    OR ("trackType" = 'DERIVED' AND "parentTrackId" IS NOT NULL)
  );

-- Valida durações e numeração de lançamento não negativas / positivas
ALTER TABLE "Track"
  ADD CONSTRAINT "Track_duration_non_negative_chk"
  CHECK ("durationSeconds" IS NULL OR "durationSeconds" >= 0);

ALTER TABLE "Recording"
  ADD CONSTRAINT "Recording_duration_non_negative_chk"
  CHECK ("durationSeconds" IS NULL OR "durationSeconds" >= 0);

ALTER TABLE "ReleaseRecording"
  ADD CONSTRAINT "ReleaseRecording_position_positive_chk"
  CHECK ("discNumber" >= 1 AND "trackNumber" >= 1);

-- Trigger para garantir que:
-- 1) parentTrackId aponta exclusivamente para uma música PRIMARY (nunca DERIVED)
-- 2) Uma música PRIMARY que já possui versões derivadas não pode ser convertida em DERIVED
CREATE OR REPLACE FUNCTION validate_track_hierarchy()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_type "TrackType";
  v_children_count INTEGER;
BEGIN
  IF NEW."trackType" = 'DERIVED' THEN
    SELECT "trackType" INTO v_parent_type
    FROM "Track"
    WHERE "id" = NEW."parentTrackId";

    IF v_parent_type IS NULL THEN
      RAISE EXCEPTION 'Música principal (%) não encontrada.', NEW."parentTrackId";
    END IF;

    IF v_parent_type <> 'PRIMARY' THEN
      RAISE EXCEPTION 'Uma versão derivada não pode ser vinculada a outra versão derivada (%).', NEW."parentTrackId";
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."trackType" = 'PRIMARY' AND NEW."trackType" = 'DERIVED' THEN
    SELECT COUNT(*) INTO v_children_count
    FROM "Track"
    WHERE "parentTrackId" = OLD."id";

    IF v_children_count > 0 THEN
      RAISE EXCEPTION 'Não é possível converter em versão derivada uma música principal que possui % versão(ões) vinculada(s).', v_children_count;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "Track_validate_hierarchy_trg" ON "Track";
CREATE TRIGGER "Track_validate_hierarchy_trg"
  BEFORE INSERT OR UPDATE OF "trackType", "parentTrackId" ON "Track"
  FOR EACH ROW
  EXECUTE FUNCTION validate_track_hierarchy();
