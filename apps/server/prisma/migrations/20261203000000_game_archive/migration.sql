-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Game" (
    "id" UUID NOT NULL,
    "roomCode" VARCHAR(6) NOT NULL,
    "finishedAt" TIMESTAMPTZ(3) NOT NULL,
    "outcome" JSONB NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameRound" (
    "gameId" UUID NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "results" JSONB NOT NULL,

    CONSTRAINT "GameRound_pkey" PRIMARY KEY ("gameId","roundNumber")
);

-- CreateIndex
CREATE INDEX "Game_finishedAt_idx" ON "Game"("finishedAt");

-- AddForeignKey
ALTER TABLE "GameRound" ADD CONSTRAINT "GameRound_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
