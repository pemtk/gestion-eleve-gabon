ALTER TABLE "organizations" ADD COLUMN "country" text DEFAULT 'GA' NOT NULL;

-- Numéros stockés en format national → E.164 (« 07123456 » → « +24107123456 »).
-- Toutes les données existantes sont gabonaises : indicatif +241 par défaut.
UPDATE "users" SET "phone" = '+241' || "phone" WHERE "phone" NOT LIKE '+%';
UPDATE "otp_codes" SET "phone" = '+241' || "phone" WHERE "phone" NOT LIKE '+%';
UPDATE "students" SET "phone" = '+241' || "phone" WHERE "phone" IS NOT NULL AND "phone" NOT LIKE '+%';
UPDATE "teachers" SET "phone" = '+241' || "phone" WHERE "phone" NOT LIKE '+%';
