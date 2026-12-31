-- CreateEnum
CREATE TYPE "ResumeDateFormat" AS ENUM ('MONTH_YEAR', 'NUMERIC', 'YEAR');

-- CreateEnum
CREATE TYPE "PeriodDisplay" AS ENUM ('DATES', 'LENGTH', 'BOTH');

-- AlterTable
ALTER TABLE "Theme" ADD COLUMN     "dateFormat" "ResumeDateFormat" NOT NULL DEFAULT 'MONTH_YEAR',
ADD COLUMN     "periodDisplay" "PeriodDisplay" NOT NULL DEFAULT 'DATES';
