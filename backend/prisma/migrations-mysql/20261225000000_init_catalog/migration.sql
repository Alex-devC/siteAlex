-- CreateTable
CREATE TABLE `CollectiveSettings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `brandName` VARCHAR(191) NOT NULL,
    `subtitle` VARCHAR(191) NOT NULL,
    `heroKicker` VARCHAR(191) NOT NULL,
    `heroTitle` VARCHAR(191) NOT NULL,
    `heroDescription` TEXT NOT NULL,
    `heroBadgeLeft` VARCHAR(191) NULL,
    `heroBadgeRight` VARCHAR(191) NULL,
    `heroImageId` VARCHAR(191) NULL,
    `aboutKicker` VARCHAR(191) NOT NULL,
    `aboutTitle` VARCHAR(191) NOT NULL,
    `aboutDescription` TEXT NOT NULL,
    `aboutTagLeft` VARCHAR(191) NULL,
    `aboutTagRight` VARCHAR(191) NULL,
    `footerCopyright` VARCHAR(191) NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Project` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `projectCode` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `pageTitle` VARCHAR(191) NOT NULL,
    `tagline` TEXT NOT NULL,
    `homeCardVariant` ENUM('FULL_SPLIT_DARK', 'POSTER_VERTICAL', 'PLAYFUL_WIDE', 'ZINE_SPREAD') NOT NULL DEFAULT 'FULL_SPLIT_DARK',
    `aboutBadge` VARCHAR(191) NOT NULL,
    `aboutHeadline` VARCHAR(191) NOT NULL,
    `aboutDescription` TEXT NOT NULL,
    `aboutMetaLeft` VARCHAR(191) NULL,
    `aboutMetaRight` VARCHAR(191) NULL,
    `aboutCardLabel` VARCHAR(191) NULL,
    `aboutCardSublabel` VARCHAR(191) NULL,
    `sonicKicker` VARCHAR(191) NOT NULL,
    `sonicTitle` VARCHAR(191) NOT NULL,
    `sonicCardLabel` VARCHAR(191) NOT NULL,
    `sonicSignatureLabel` VARCHAR(191) NOT NULL,
    `sonicLayout` ENUM('STACKED', 'GRID_2X2') NOT NULL DEFAULT 'GRID_2X2',
    `musicalStylesSummary` TEXT NULL,
    `languagesSummary` VARCHAR(191) NULL,
    `catalogDescription` TEXT NULL,
    `downloadPublicDesc` TEXT NULL,
    `downloadRestrictedDesc` TEXT NULL,
    `smartlinkUrl` TEXT NULL,
    `smartlinkLabel` VARCHAR(191) NULL,
    `djNetworkDescription` TEXT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `isVisibleOnHome` BOOLEAN NOT NULL DEFAULT false,
    `showUpcomingSection` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Project_slug_key`(`slug`),
    INDEX `Project_status_isVisibleOnHome_displayOrder_idx`(`status`, `isVisibleOnHome`, `displayOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProjectTheme` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `waveformVariant` ENUM('BARS', 'ORGANIC', 'MELODY', 'PUNK') NOT NULL DEFAULT 'BARS',
    `radiusScale` ENUM('SHARP', 'SOFT', 'ROUNDED') NOT NULL DEFAULT 'SHARP',
    `borderWeight` ENUM('THIN', 'BOLD') NOT NULL DEFAULT 'THIN',
    `headerStyle` VARCHAR(191) NOT NULL DEFAULT 'default',
    `tokensJson` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ProjectTheme_projectId_key`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProjectSonicPillar` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `indexLabel` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `value` VARCHAR(191) NULL,

    INDEX `ProjectSonicPillar_projectId_sortOrder_idx`(`projectId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProjectAsset` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `mediaAssetId` VARCHAR(191) NOT NULL,
    `slot` ENUM('CARD_COVER', 'CARD_LOGO', 'CARD_BG', 'HERO_LOGO', 'HERO_VISUAL', 'ABOUT_VISUAL', 'RELEASE_COVER') NOT NULL,
    `altText` VARCHAR(191) NOT NULL,
    `captionLeft` VARCHAR(191) NULL,
    `captionRight` VARCHAR(191) NULL,
    `isProvisional` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ProjectAsset_mediaAssetId_idx`(`mediaAssetId`),
    UNIQUE INDEX `ProjectAsset_projectId_slot_key`(`projectId`, `slot`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProjectStreamingLink` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `platform` ENUM('SPOTIFY', 'APPLE_MUSIC', 'YOUTUBE_MUSIC', 'AMAZON_MUSIC', 'DEEZER', 'TIDAL') NOT NULL,
    `url` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `ProjectStreamingLink_projectId_sortOrder_idx`(`projectId`, `sortOrder`),
    UNIQUE INDEX `ProjectStreamingLink_projectId_platform_key`(`projectId`, `platform`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Artist` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Artist_slug_key`(`slug`),
    INDEX `Artist_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MusicalWork` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `iswc` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MusicalWork_iswc_key`(`iswc`),
    INDEX `MusicalWork_title_idx`(`title`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MusicalWorkContributor` (
    `id` VARCHAR(191) NOT NULL,
    `workId` VARCHAR(191) NOT NULL,
    `artistId` VARCHAR(191) NOT NULL,
    `role` ENUM('PRIMARY_ARTIST', 'FEATURED_ARTIST', 'REMIXER', 'PRODUCER', 'CO_PRODUCER', 'COMPOSER', 'LYRICIST', 'VOCALIST', 'INSTRUMENTALIST', 'ENGINEER', 'OTHER') NOT NULL DEFAULT 'COMPOSER',
    `roleLabel` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MusicalWorkContributor_artistId_idx`(`artistId`),
    UNIQUE INDEX `MusicalWorkContributor_workId_artistId_role_key`(`workId`, `artistId`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VersionType` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `VersionType_slug_key`(`slug`),
    UNIQUE INDEX `VersionType_name_key`(`name`),
    INDEX `VersionType_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Release` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `releaseType` ENUM('SINGLE', 'EP', 'ALBUM', 'REMIX_PACK', 'OTHER') NULL,
    `status` ENUM('DRAFT', 'UPCOMING', 'RELEASED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `releaseDate` DATETIME(3) NULL,
    `showCountdown` BOOLEAN NOT NULL DEFAULT false,
    `upc` VARCHAR(191) NULL,
    `catalogNumber` VARCHAR(191) NULL,
    `distributorName` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `presaveUrl` TEXT NULL,
    `smartlinkUrl` TEXT NULL,
    `coverAssetId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Release_upc_key`(`upc`),
    INDEX `Release_projectId_status_isFeatured_idx`(`projectId`, `status`, `isFeatured`),
    UNIQUE INDEX `Release_projectId_slug_key`(`projectId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Track` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `workId` VARCHAR(191) NULL,
    `trackType` ENUM('PRIMARY', 'DERIVED') NOT NULL,
    `parentTrackId` VARCHAR(191) NULL,
    `versionTypeId` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `title` VARCHAR(191) NOT NULL,
    `versionLabel` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `durationSeconds` INTEGER NULL,
    `releaseDate` DATETIME(3) NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `accessLevel` ENUM('PUBLIC', 'DJ_ONLY', 'RESTRICTED') NOT NULL DEFAULT 'RESTRICTED',
    `allowLocalPlayback` BOOLEAN NOT NULL DEFAULT false,
    `allowDownload` BOOLEAN NOT NULL DEFAULT false,
    `audioAssetId` VARCHAR(191) NULL,
    `previewAudioAssetId` VARCHAR(191) NULL,
    `publicDownloadAssetId` VARCHAR(191) NULL,
    `coverAssetId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Track_projectId_trackType_status_idx`(`projectId`, `trackType`, `status`),
    INDEX `Track_parentTrackId_sortOrder_idx`(`parentTrackId`, `sortOrder`),
    INDEX `Track_workId_idx`(`workId`),
    INDEX `Track_versionTypeId_idx`(`versionTypeId`),
    INDEX `Track_accessLevel_status_idx`(`accessLevel`, `status`),
    INDEX `Track_title_idx`(`title`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TrackContributor` (
    `id` VARCHAR(191) NOT NULL,
    `trackId` VARCHAR(191) NOT NULL,
    `artistId` VARCHAR(191) NOT NULL,
    `role` ENUM('PRIMARY_ARTIST', 'FEATURED_ARTIST', 'REMIXER', 'PRODUCER', 'CO_PRODUCER', 'COMPOSER', 'LYRICIST', 'VOCALIST', 'INSTRUMENTALIST', 'ENGINEER', 'OTHER') NOT NULL DEFAULT 'FEATURED_ARTIST',
    `roleLabel` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TrackContributor_artistId_idx`(`artistId`),
    UNIQUE INDEX `TrackContributor_trackId_artistId_role_key`(`trackId`, `artistId`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Recording` (
    `id` VARCHAR(191) NOT NULL,
    `trackId` VARCHAR(191) NOT NULL,
    `workId` VARCHAR(191) NULL,
    `title` VARCHAR(191) NOT NULL,
    `isrc` VARCHAR(191) NULL,
    `durationSeconds` INTEGER NULL,
    `recordedAt` DATETIME(3) NULL,
    `audioAssetId` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'MASTERED', 'RELEASED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Recording_isrc_key`(`isrc`),
    INDEX `Recording_trackId_idx`(`trackId`),
    INDEX `Recording_workId_idx`(`workId`),
    INDEX `Recording_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReleaseRecording` (
    `id` VARCHAR(191) NOT NULL,
    `releaseId` VARCHAR(191) NOT NULL,
    `recordingId` VARCHAR(191) NOT NULL,
    `discNumber` INTEGER NOT NULL DEFAULT 1,
    `trackNumber` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReleaseRecording_recordingId_idx`(`recordingId`),
    UNIQUE INDEX `ReleaseRecording_releaseId_recordingId_key`(`releaseId`, `recordingId`),
    UNIQUE INDEX `ReleaseRecording_releaseId_discNumber_trackNumber_key`(`releaseId`, `discNumber`, `trackNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExternalPlatform` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NULL,
    `baseUrl` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ExternalPlatform_slug_key`(`slug`),
    UNIQUE INDEX `ExternalPlatform_name_key`(`name`),
    INDEX `ExternalPlatform_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExternalPublication` (
    `id` VARCHAR(191) NOT NULL,
    `trackId` VARCHAR(191) NOT NULL,
    `recordingId` VARCHAR(191) NULL,
    `releaseId` VARCHAR(191) NULL,
    `platformId` VARCHAR(191) NOT NULL,
    `distributorName` VARCHAR(191) NULL,
    `publicationType` ENUM('STREAMING', 'DIRECT_RELEASE', 'EXCLUSIVE', 'PRE_SAVE', 'PREVIEW', 'VIDEO', 'DOWNLOAD', 'OTHER') NOT NULL DEFAULT 'STREAMING',
    `externalUrl` TEXT NULL,
    `externalId` VARCHAR(191) NULL,
    `publishedAt` DATETIME(3) NULL,
    `status` ENUM('DRAFT', 'SCHEDULED', 'PUBLISHED', 'TAKEN_DOWN', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ExternalPublication_trackId_status_idx`(`trackId`, `status`),
    INDEX `ExternalPublication_trackId_platformId_idx`(`trackId`, `platformId`),
    INDEX `ExternalPublication_platformId_status_idx`(`platformId`, `status`),
    INDEX `ExternalPublication_recordingId_idx`(`recordingId`),
    INDEX `ExternalPublication_releaseId_idx`(`releaseId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MediaAsset` (
    `id` VARCHAR(191) NOT NULL,
    `originalName` VARCHAR(191) NOT NULL,
    `storedFileName` VARCHAR(191) NOT NULL,
    `category` ENUM('IMAGENS', 'FOTOS', 'MUSICAS', 'PREVIEWS', 'DJ_NETWORK', 'DOCUMENTOS', 'OUTROS') NOT NULL,
    `djSubcategory` ENUM('STEMS', 'INSTRUMENTAIS', 'VOCAIS', 'REMIXES', 'PROMOCIONAIS') NULL,
    `projectId` VARCHAR(191) NULL,
    `relativePath` VARCHAR(191) NOT NULL,
    `extension` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `visibility` ENUM('PUBLIC', 'PRIVATE_DJ', 'ADMIN_ONLY') NOT NULL DEFAULT 'ADMIN_ONLY',
    `isProvisional` BOOLEAN NOT NULL DEFAULT false,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `durationSeconds` INTEGER NULL,
    `uploadedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MediaAsset_relativePath_key`(`relativePath`),
    INDEX `MediaAsset_category_djSubcategory_idx`(`category`, `djSubcategory`),
    INDEX `MediaAsset_projectId_idx`(`projectId`),
    INDEX `MediaAsset_visibility_idx`(`visibility`),
    INDEX `MediaAsset_extension_idx`(`extension`),
    INDEX `MediaAsset_originalName_idx`(`originalName`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DjExclusiveAsset` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `releaseId` VARCHAR(191) NULL,
    `trackId` VARCHAR(191) NULL,
    `mediaAssetId` VARCHAR(191) NOT NULL,
    `category` ENUM('STEMS', 'INSTRUMENTAIS', 'VOCAIS', 'REMIXES', 'PROMOCIONAIS') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `downloadCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `DjExclusiveAsset_projectId_category_isActive_idx`(`projectId`, `category`, `isActive`),
    INDEX `DjExclusiveAsset_mediaAssetId_idx`(`mediaAssetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'DJ_MEMBER') NOT NULL DEFAULT 'DJ_MEMBER',
    `status` ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    `djArtistName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `lastLoginAt` DATETIME(3) NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    INDEX `User_role_status_idx`(`role`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserSession` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `userAgent` VARCHAR(191) NULL,
    `ipAddress` VARCHAR(191) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `UserSession_tokenHash_key`(`tokenHash`),
    INDEX `UserSession_userId_idx`(`userId`),
    INDEX `UserSession_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DjAccessRequest` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `djName` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `portfolioUrl` TEXT NULL,
    `message` TEXT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `DjAccessRequest_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `DjAccessRequest_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DjInvitationToken` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `DjInvitationToken_requestId_key`(`requestId`),
    UNIQUE INDEX `DjInvitationToken_tokenHash_key`(`tokenHash`),
    INDEX `DjInvitationToken_email_idx`(`email`),
    INDEX `DjInvitationToken_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `metadataJson` JSON NULL,
    `ipAddress` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_action_createdAt_idx`(`action`, `createdAt`),
    INDEX `AuditLog_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `AuditLog_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CollectiveSettings` ADD CONSTRAINT `CollectiveSettings_heroImageId_fkey` FOREIGN KEY (`heroImageId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProjectTheme` ADD CONSTRAINT `ProjectTheme_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProjectSonicPillar` ADD CONSTRAINT `ProjectSonicPillar_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProjectAsset` ADD CONSTRAINT `ProjectAsset_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProjectAsset` ADD CONSTRAINT `ProjectAsset_mediaAssetId_fkey` FOREIGN KEY (`mediaAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProjectStreamingLink` ADD CONSTRAINT `ProjectStreamingLink_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MusicalWorkContributor` ADD CONSTRAINT `MusicalWorkContributor_workId_fkey` FOREIGN KEY (`workId`) REFERENCES `MusicalWork`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MusicalWorkContributor` ADD CONSTRAINT `MusicalWorkContributor_artistId_fkey` FOREIGN KEY (`artistId`) REFERENCES `Artist`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Release` ADD CONSTRAINT `Release_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Release` ADD CONSTRAINT `Release_coverAssetId_fkey` FOREIGN KEY (`coverAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_workId_fkey` FOREIGN KEY (`workId`) REFERENCES `MusicalWork`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_parentTrackId_fkey` FOREIGN KEY (`parentTrackId`) REFERENCES `Track`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_versionTypeId_fkey` FOREIGN KEY (`versionTypeId`) REFERENCES `VersionType`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_audioAssetId_fkey` FOREIGN KEY (`audioAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_previewAudioAssetId_fkey` FOREIGN KEY (`previewAudioAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_publicDownloadAssetId_fkey` FOREIGN KEY (`publicDownloadAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Track` ADD CONSTRAINT `Track_coverAssetId_fkey` FOREIGN KEY (`coverAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TrackContributor` ADD CONSTRAINT `TrackContributor_trackId_fkey` FOREIGN KEY (`trackId`) REFERENCES `Track`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TrackContributor` ADD CONSTRAINT `TrackContributor_artistId_fkey` FOREIGN KEY (`artistId`) REFERENCES `Artist`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Recording` ADD CONSTRAINT `Recording_trackId_fkey` FOREIGN KEY (`trackId`) REFERENCES `Track`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Recording` ADD CONSTRAINT `Recording_workId_fkey` FOREIGN KEY (`workId`) REFERENCES `MusicalWork`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Recording` ADD CONSTRAINT `Recording_audioAssetId_fkey` FOREIGN KEY (`audioAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReleaseRecording` ADD CONSTRAINT `ReleaseRecording_releaseId_fkey` FOREIGN KEY (`releaseId`) REFERENCES `Release`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReleaseRecording` ADD CONSTRAINT `ReleaseRecording_recordingId_fkey` FOREIGN KEY (`recordingId`) REFERENCES `Recording`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExternalPublication` ADD CONSTRAINT `ExternalPublication_trackId_fkey` FOREIGN KEY (`trackId`) REFERENCES `Track`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExternalPublication` ADD CONSTRAINT `ExternalPublication_recordingId_fkey` FOREIGN KEY (`recordingId`) REFERENCES `Recording`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExternalPublication` ADD CONSTRAINT `ExternalPublication_releaseId_fkey` FOREIGN KEY (`releaseId`) REFERENCES `Release`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExternalPublication` ADD CONSTRAINT `ExternalPublication_platformId_fkey` FOREIGN KEY (`platformId`) REFERENCES `ExternalPlatform`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MediaAsset` ADD CONSTRAINT `MediaAsset_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MediaAsset` ADD CONSTRAINT `MediaAsset_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjExclusiveAsset` ADD CONSTRAINT `DjExclusiveAsset_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjExclusiveAsset` ADD CONSTRAINT `DjExclusiveAsset_releaseId_fkey` FOREIGN KEY (`releaseId`) REFERENCES `Release`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjExclusiveAsset` ADD CONSTRAINT `DjExclusiveAsset_trackId_fkey` FOREIGN KEY (`trackId`) REFERENCES `Track`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjExclusiveAsset` ADD CONSTRAINT `DjExclusiveAsset_mediaAssetId_fkey` FOREIGN KEY (`mediaAssetId`) REFERENCES `MediaAsset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserSession` ADD CONSTRAINT `UserSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjAccessRequest` ADD CONSTRAINT `DjAccessRequest_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjInvitationToken` ADD CONSTRAINT `DjInvitationToken_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `DjAccessRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DjInvitationToken` ADD CONSTRAINT `DjInvitationToken_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- REGRAS DE INTEGRIDADE DE DOMÍNIO — CATÁLOGO MUSICAL (MySQL 8.0.16+)
-- -----------------------------------------------------------------------------

-- Impede auto-referência (uma música não pode ser música-mãe de si mesma)
ALTER TABLE `Track`
  ADD CONSTRAINT `Track_no_self_parent_chk`
  CHECK (`parentTrackId` IS NULL OR `parentTrackId` <> `id`);

-- Garante coerência entre trackType e parentTrackId:
-- PRIMARY  => parentTrackId IS NULL
-- DERIVED  => parentTrackId IS NOT NULL
ALTER TABLE `Track`
  ADD CONSTRAINT `Track_hierarchy_type_chk`
  CHECK (
    (`trackType` = 'PRIMARY' AND `parentTrackId` IS NULL)
    OR (`trackType` = 'DERIVED' AND `parentTrackId` IS NOT NULL)
  );

-- Valida durações e numeração de lançamento não negativas / positivas
ALTER TABLE `Track`
  ADD CONSTRAINT `Track_duration_non_negative_chk`
  CHECK (`durationSeconds` IS NULL OR `durationSeconds` >= 0);

ALTER TABLE `Recording`
  ADD CONSTRAINT `Recording_duration_non_negative_chk`
  CHECK (`durationSeconds` IS NULL OR `durationSeconds` >= 0);

ALTER TABLE `ReleaseRecording`
  ADD CONSTRAINT `ReleaseRecording_position_positive_chk`
  CHECK (`discNumber` >= 1 AND `trackNumber` >= 1);

-- Nota: Os triggers MySQL para validar parent.trackType = 'PRIMARY' e impedir
-- rebaixamento de PRIMARY com versões encontram-se em triggers.optional.sql
-- (evita diretiva DELIMITER incompatível com executores SQL padrão).
-- A camada de serviço também impõe essas regras atomicamente dentro de transações.
