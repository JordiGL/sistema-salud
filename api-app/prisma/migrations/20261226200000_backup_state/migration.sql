-- CreateTable
CREATE TABLE "backup_state" (
    "id" TEXT NOT NULL DEFAULT 'last',
    "lastAt" TIMESTAMP(3) NOT NULL,
    "warnedAt" TIMESTAMP(3),

    CONSTRAINT "backup_state_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "backup_state" ENABLE ROW LEVEL SECURITY;
