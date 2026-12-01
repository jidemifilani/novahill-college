-- AlterTable
ALTER TABLE "media_assets" ADD COLUMN     "originalFileId" UUID,
ADD COLUMN     "edits" JSONB,
ADD COLUMN     "focusX" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "focusY" INTEGER NOT NULL DEFAULT 50;

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_originalFileId_key" ON "media_assets"("originalFileId");

-- The new permission and who has it by default, so a live site does not need
-- a full re-seed. Super Admin needs no row. Safe on a database whose roles
-- have not been seeded yet, and alongside the seed.
INSERT INTO "permissions" ("key", "resource", "action", "group", "description")
VALUES ('theme.manage', 'theme', 'manage', 'Website', 'Change the site theme: colours, fonts, shape, light or dark, and the logo')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "roles" r CROSS JOIN "permissions" p
WHERE r."key" IN ('principal', 'communications') AND p."key" = 'theme.manage'
ON CONFLICT DO NOTHING;
