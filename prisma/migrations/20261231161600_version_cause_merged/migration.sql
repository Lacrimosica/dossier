-- AlterEnum
-- This migration adds more than one value to an enum.
ALTER TYPE "VersionCause" ADD VALUE 'BEFORE_MERGE';
ALTER TYPE "VersionCause" ADD VALUE 'MERGED';
