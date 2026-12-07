CREATE TABLE "GameAccess" (
    "gameId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    CONSTRAINT "GameAccess_pkey" PRIMARY KEY ("gameId", "playerId")
);

CREATE UNIQUE INDEX "GameAccess_gameId_tokenHash_key" ON "GameAccess"("gameId", "tokenHash");

ALTER TABLE "GameAccess" ADD CONSTRAINT "GameAccess_gameId_fkey"
FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
