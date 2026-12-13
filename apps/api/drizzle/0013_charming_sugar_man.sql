ALTER TABLE "institutional_users" RENAME COLUMN "country" TO "countries";
ALTER TABLE "institutional_users" ALTER COLUMN "countries" DROP DEFAULT;
ALTER TABLE "institutional_users" ALTER COLUMN "countries" SET DATA TYPE text[] USING ARRAY["countries"];
ALTER TABLE "institutional_users" ALTER COLUMN "countries" SET DEFAULT '{GA}'::text[];
