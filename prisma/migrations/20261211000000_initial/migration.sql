-- Initial SQLite schema. Back up existing databases before applying migrations.
CREATE TABLE "TeamMember" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT "CALLER",
  "active" BOOLEAN NOT NULL DEFAULT true,
  "note" TEXT,
  "passwordHash" TEXT
);

CREATE TABLE "Contact" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "originalPhone" TEXT,
  "company" TEXT,
  "email" TEXT,
  "status" TEXT NOT NULL DEFAULT "Fresh AI",
  "source" TEXT NOT NULL DEFAULT "Manual",
  "saved" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  "lastMessagedAt" DATETIME,
  "assigneeId" TEXT,
  "groupId" TEXT,
  FOREIGN KEY ("assigneeId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "Label" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT "#3498db"
);

CREATE TABLE "Group" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL
);

CREATE TABLE "Template" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT "Sales",
  "body" TEXT NOT NULL
);

CREATE TABLE "FollowUp" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "note" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT "Note",
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "nextAt" DATETIME,
  "contactId" TEXT NOT NULL,
  "memberId" TEXT,
  "externalId" TEXT,
  FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "Campaign" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "filterJson" TEXT NOT NULL DEFAULT "{}",
  "status" TEXT NOT NULL DEFAULT "Draft",
  "total" INTEGER NOT NULL DEFAULT 0,
  "sentCount" INTEGER NOT NULL DEFAULT 0,
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" DATETIME
);

CREATE TABLE "Message" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "campaignId" TEXT NOT NULL,
  "contactId" TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT "Pending",
  "sentAt" DATETIME,
  "providerId" TEXT,
  "error" TEXT,
  FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ScrapeJob" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "query" TEXT NOT NULL,
  "maxResults" INTEGER NOT NULL DEFAULT 20,
  "lang" TEXT NOT NULL DEFAULT "en",
  "status" TEXT NOT NULL DEFAULT "done",
  "mode" TEXT NOT NULL DEFAULT "demo",
  "resultCount" INTEGER NOT NULL DEFAULT 0,
  "importedCount" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ScrapeResult" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "jobId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT,
  "address" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "website" TEXT,
  "rating" REAL,
  "reviews" INTEGER,
  "lat" REAL,
  "lng" REAL,
  "placeId" TEXT,
  "googleUrl" TEXT,
  "imported" BOOLEAN NOT NULL DEFAULT false,
  "contactId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("jobId") REFERENCES "ScrapeJob"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "_ContactToLabel" ("A" TEXT NOT NULL REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE, "B" TEXT NOT NULL REFERENCES "Label"("id") ON DELETE CASCADE ON UPDATE CASCADE);

CREATE UNIQUE INDEX "TeamMember_email_key" ON "TeamMember"("email");
CREATE UNIQUE INDEX "Contact_phone_key" ON "Contact"("phone");
CREATE INDEX "Contact_status_idx" ON "Contact"("status");
CREATE INDEX "Contact_source_idx" ON "Contact"("source");
CREATE INDEX "Contact_assigneeId_idx" ON "Contact"("assigneeId");
CREATE INDEX "Contact_createdAt_idx" ON "Contact"("createdAt");
CREATE UNIQUE INDEX "Label_name_key" ON "Label"("name");
CREATE UNIQUE INDEX "Group_name_key" ON "Group"("name");
CREATE UNIQUE INDEX "Template_name_key" ON "Template"("name");
CREATE UNIQUE INDEX "FollowUp_externalId_key" ON "FollowUp"("externalId");
CREATE INDEX "FollowUp_contactId_createdAt_idx" ON "FollowUp"("contactId","createdAt");
CREATE UNIQUE INDEX "Message_campaignId_contactId_key" ON "Message"("campaignId","contactId");
CREATE INDEX "ScrapeResult_jobId_idx" ON "ScrapeResult"("jobId");
CREATE UNIQUE INDEX "_ContactToLabel_AB_unique" ON "_ContactToLabel"("A", "B");
CREATE INDEX "_ContactToLabel_B_index" ON "_ContactToLabel"("B");
