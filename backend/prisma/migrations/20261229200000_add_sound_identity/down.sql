-- Rollback manual reversível para a migration 20261229200000_add_sound_identity.
-- Remove apenas as tabelas e enum criados por essa migration, sem afetar Project ou outros módulos.

DROP TABLE IF EXISTS "SoundIdentityGenre";
DROP TABLE IF EXISTS "SoundGenre";
DROP TABLE IF EXISTS "SoundIdentity";
DROP TYPE IF EXISTS "SoundGenreType";
