CREATE TABLE "subscription_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"amount" integer NOT NULL,
	"method" text NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"paid_on" text NOT NULL,
	"covers_from" text NOT NULL,
	"covers_to" text NOT NULL,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "attendance_class_date_student_uq";--> statement-breakpoint
DROP INDEX "evaluations_class_subject_term_label_uq";--> statement-breakpoint
ALTER TABLE "students" ALTER COLUMN "class_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "school_years" DROP CONSTRAINT "school_years_pkey";--> statement-breakpoint
ALTER TABLE "school_years" ADD COLUMN "id" text;--> statement-breakpoint
UPDATE "school_years" SET "id" = gen_random_uuid()::text;--> statement-breakpoint
ALTER TABLE "school_years" ADD PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "left_on" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "left_reason" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "last_class" text;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "left_on" text;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN "lesson" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN "subject" text;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "key" text;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "opened_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "occurrences" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_subscriptions" ADD COLUMN "trial" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "org_subscriptions" ADD COLUMN "ends_on" text;--> statement-breakpoint
ALTER TABLE "evaluations" ADD COLUMN "year" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Notes déjà publiées : rattachées à l'année enregistrée par l'école.
UPDATE "evaluations" e SET "year" = y."label" FROM "school_years" y WHERE y."school_id" = e."school_id" AND y."active";--> statement-breakpoint
-- Essais en cours : 30 jours à partir de cette mise à jour (la date d'ouverture n'était pas enregistrée).
UPDATE "org_subscriptions" s SET "trial" = true, "ends_on" = to_char(now() + interval '30 days', 'YYYY-MM-DD') FROM "organizations" o WHERE o."id" = s."org_id" AND o."status" LIKE 'Essai%';--> statement-breakpoint
UPDATE "org_subscriptions" s SET "ends_on" = to_char(to_date(o."due", 'DD/MM/YYYY'), 'YYYY-MM-DD') FROM "organizations" o WHERE o."id" = s."org_id" AND NOT s."trial" AND o."due" ~ '^\d{2}/\d{2}/\d{4}$';--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "due";--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subscription_payments_org_idx" ON "subscription_payments" USING btree ("org_id","paid_on");--> statement-breakpoint
CREATE UNIQUE INDEX "school_years_school_label_uq" ON "school_years" USING btree ("school_id","label");--> statement-breakpoint
CREATE UNIQUE INDEX "school_years_one_active_uq" ON "school_years" USING btree ("school_id") WHERE "school_years"."active";--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_class_date_student_uq" ON "attendance_records" USING btree ("class_id","date","lesson","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluations_class_subject_term_label_uq" ON "evaluations" USING btree ("class_id","subject","year","trimester","label");--> statement-breakpoint
ALTER TABLE "classes" DROP COLUMN "student_count";