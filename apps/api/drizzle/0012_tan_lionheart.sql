ALTER TABLE "institutional_users" ADD COLUMN "country" text DEFAULT 'GA' NOT NULL;--> statement-breakpoint
ALTER TABLE "institutional_users" ADD COLUMN "provinces" text[];