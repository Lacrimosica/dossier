-- CreateEnum
CREATE TYPE "PhotoBackground" AS ENUM ('ORIGINAL', 'WHITE', 'TINT');

-- AlterTable
ALTER TABLE "Theme" ADD COLUMN     "photoBackground" "PhotoBackground" NOT NULL DEFAULT 'ORIGINAL';
