-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_VisitorEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "medium" TEXT NOT NULL DEFAULT '',
    "campaign" TEXT NOT NULL DEFAULT '',
    "keyword" TEXT NOT NULL DEFAULT '',
    "referrer" TEXT NOT NULL DEFAULT '',
    "page" TEXT NOT NULL DEFAULT '',
    "productId" TEXT,
    "productName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_VisitorEvent" ("campaign", "createdAt", "id", "keyword", "medium", "productId", "productName", "referrer", "sessionId", "source") SELECT "campaign", "createdAt", "id", "keyword", "medium", "productId", "productName", "referrer", "sessionId", "source" FROM "VisitorEvent";
DROP TABLE "VisitorEvent";
ALTER TABLE "new_VisitorEvent" RENAME TO "VisitorEvent";
CREATE INDEX "VisitorEvent_createdAt_idx" ON "VisitorEvent"("createdAt");
CREATE INDEX "VisitorEvent_source_idx" ON "VisitorEvent"("source");
CREATE INDEX "VisitorEvent_sessionId_idx" ON "VisitorEvent"("sessionId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
