ALTER TABLE "user" ADD COLUMN IF NOT EXISTS initials text;
CREATE UNIQUE INDEX IF NOT EXISTS user_initials_unique ON "user" (upper(initials)) WHERE initials IS NOT NULL;
