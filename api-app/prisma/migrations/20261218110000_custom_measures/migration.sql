-- CreateTable
CREATE TABLE "custom_measures" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "decimals" INTEGER NOT NULL DEFAULT 0,
    "min" DOUBLE PRECISION NOT NULL,
    "max" DOUBLE PRECISION NOT NULL,
    "warningMin" DOUBLE PRECISION,
    "warningMax" DOUBLE PRECISION,
    "dangerMin" DOUBLE PRECISION,
    "dangerMax" DOUBLE PRECISION,
    "group" TEXT NOT NULL DEFAULT 'vitals',
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_measures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "custom_measures_profileId_idx" ON "custom_measures"("profileId");

-- AddForeignKey
ALTER TABLE "custom_measures" ADD CONSTRAINT "custom_measures_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
