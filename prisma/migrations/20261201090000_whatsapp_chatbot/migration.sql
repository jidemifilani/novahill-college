-- CreateEnum
CREATE TYPE "WhatsAppMode" AS ENUM ('BOT', 'STAFF');

-- CreateEnum
CREATE TYPE "WhatsAppAuthor" AS ENUM ('CONTACT', 'BOT', 'AI', 'STAFF');

-- CreateTable
CREATE TABLE "whatsapp_chats" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" VARCHAR(160),
    "phone" VARCHAR(20),
    "name" VARCHAR(120),
    "mode" "WhatsAppMode" NOT NULL DEFAULT 'BOT',
    "state" JSONB,
    "guardianId" UUID,
    "linkedUntil" TIMESTAMP(3),
    "waitingSince" TIMESTAMP(3),
    "unread" INTEGER NOT NULL DEFAULT 0,
    "lastInboundAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leasedUntil" TIMESTAMP(3),
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_chats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "chatId" UUID NOT NULL,
    "author" "WhatsAppAuthor" NOT NULL,
    "body" VARCHAR(4096) NOT NULL,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "options" JSONB,
    "status" VARCHAR(16) NOT NULL,
    "providerId" VARCHAR(160),
    "error" VARCHAR(500),
    "sentById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_link_codes" (
    "guardianId" UUID NOT NULL,
    "channel" VARCHAR(8) NOT NULL,
    "codeHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_link_codes_pkey" PRIMARY KEY ("guardianId","channel")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_chats_userId_key" ON "whatsapp_chats"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_chats_phone_key" ON "whatsapp_chats"("phone");

-- CreateIndex
CREATE INDEX "whatsapp_chats_simulated_waitingSince_idx" ON "whatsapp_chats"("simulated", "waitingSince");

-- CreateIndex
CREATE INDEX "whatsapp_chats_simulated_lastMessageAt_idx" ON "whatsapp_chats"("simulated", "lastMessageAt");

-- CreateIndex
CREATE INDEX "whatsapp_chats_guardianId_idx" ON "whatsapp_chats"("guardianId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_messages_providerId_key" ON "whatsapp_messages"("providerId");

-- CreateIndex
CREATE INDEX "whatsapp_messages_chatId_createdAt_idx" ON "whatsapp_messages"("chatId", "createdAt");

-- CreateIndex
CREATE INDEX "whatsapp_messages_author_createdAt_idx" ON "whatsapp_messages"("author", "createdAt");

-- AddForeignKey
ALTER TABLE "whatsapp_chats" ADD CONSTRAINT "whatsapp_chats_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "whatsapp_chats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_link_codes" ADD CONSTRAINT "whatsapp_link_codes_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardians"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The new permissions and who has them by default, so a live site does not
-- need a full re-seed. Super Admin needs no row. Safe on a database whose
-- roles have not been seeded yet, and alongside the seed.
INSERT INTO "permissions" ("key", "resource", "action", "group", "description")
VALUES
  ('whatsapp.reply', 'whatsapp', 'reply', 'Messages', 'Read and answer WhatsApp chats, and try the WhatsApp bot'),
  ('whatsapp.configure', 'whatsapp', 'configure', 'Messages', 'Connect WhatsApp, enter its keys and change how the bot answers')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "roles" r CROSS JOIN "permissions" p
WHERE r."key" IN ('principal', 'communications', 'admissions_officer') AND p."key" = 'whatsapp.reply'
ON CONFLICT DO NOTHING;
