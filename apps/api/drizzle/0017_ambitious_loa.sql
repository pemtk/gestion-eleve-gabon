CREATE TABLE "pending_signups" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "code_expires_at" timestamp with time zone DEFAULT now() + interval '180 days' NOT NULL;--> statement-breakpoint
CREATE INDEX "pending_signups_phone_idx" ON "pending_signups" USING btree ("phone");--> statement-breakpoint
-- Codes parents : 6 chiffres devinables, portés à 8 (uniques, puisque les 6 premiers le sont déjà). Les fiches imprimées sont à refaire.
UPDATE "students" SET "code" = "code" || lpad(floor(random() * 100)::int::text, 2, '0') WHERE length("code") = 6;--> statement-breakpoint
-- Inscriptions jamais validées par SMS : elles réservaient le numéro d'autrui avec un mot de passe choisi par un inconnu.
DELETE FROM "users" u WHERE u."activated" = false AND u."role" = 'parent' AND u."id" = 'u-' || u."phone"
  AND NOT EXISTS (SELECT 1 FROM "student_parents" p WHERE p."parent_user_id" = u."id");--> statement-breakpoint
UPDATE "users" SET "password_hash" = NULL WHERE "activated" = false;
