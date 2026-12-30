-- Migration incremental espelho MySQL — NÃO destrutiva:
-- Adiciona SoundIdentity, SoundGenre e SoundIdentityGenre (PRIMARY / SECONDARY).

CREATE TABLE `SoundIdentity` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `sectionTitle` VARCHAR(191) NOT NULL,
    `essence` TEXT NOT NULL,
    `influences` TEXT NULL,
    `productionCharacteristics` TEXT NULL,
    `vocals` TEXT NULL,
    `instrumentation` TEXT NULL,
    `atmosphere` TEXT NULL,
    `experience` TEXT NULL,
    `highlights` JSON NOT NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SoundIdentity_projectId_key`(`projectId`),
    INDEX `SoundIdentity_isPublished_idx`(`isPublished`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SoundGenre` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SoundGenre_slug_key`(`slug`),
    INDEX `SoundGenre_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SoundIdentityGenre` (
    `id` VARCHAR(191) NOT NULL,
    `soundIdentityId` VARCHAR(191) NOT NULL,
    `genreId` VARCHAR(191) NOT NULL,
    `genreType` ENUM('PRIMARY', 'SECONDARY') NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `SoundIdentityGenre_soundIdentityId_genreId_key`(`soundIdentityId`, `genreId`),
    INDEX `SoundIdentityGenre_soundIdentityId_genreType_sortOrder_idx`(`soundIdentityId`, `genreType`, `sortOrder`),
    INDEX `SoundIdentityGenre_genreId_idx`(`genreId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `SoundIdentity` ADD CONSTRAINT `SoundIdentity_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `SoundIdentityGenre` ADD CONSTRAINT `SoundIdentityGenre_soundIdentityId_fkey` FOREIGN KEY (`soundIdentityId`) REFERENCES `SoundIdentity`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `SoundIdentityGenre` ADD CONSTRAINT `SoundIdentityGenre_genreId_fkey` FOREIGN KEY (`genreId`) REFERENCES `SoundGenre`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
