CREATE TABLE "CodeWorkspace" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'code',
    "files" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CodeWorkspace_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CodeWorkspace_userId_updatedAt_idx" ON "CodeWorkspace"("userId", "updatedAt");

ALTER TABLE "CodeWorkspace"
ADD CONSTRAINT "CodeWorkspace_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
