CREATE TYPE "BusClimate" AS ENUM ('AC', 'NON_AC');
ALTER TABLE "Bus" ADD COLUMN "climate" "BusClimate" NOT NULL DEFAULT 'AC';
