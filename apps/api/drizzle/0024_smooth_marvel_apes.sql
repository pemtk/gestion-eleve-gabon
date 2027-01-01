CREATE TABLE "job_application_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"application_id" text NOT NULL,
	"category" text NOT NULL,
	"label" text NOT NULL,
	"file_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_application_documents_file_id_unique" UNIQUE("file_id")
);
--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"opening_id" text,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"received_on" date NOT NULL,
	"status" text DEFAULT 'Reçue' NOT NULL,
	"decision_note" text DEFAULT '' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"staff_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_applications_staff_id_unique" UNIQUE("staff_id"),
	CONSTRAINT "job_applications_id_school_uq" UNIQUE("id","school_id")
);
--> statement-breakpoint
CREATE TABLE "job_interviews" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"application_id" text NOT NULL,
	"date" date NOT NULL,
	"time" text NOT NULL,
	"place" text DEFAULT '' NOT NULL,
	"interviewers" text DEFAULT '' NOT NULL,
	"rating" integer,
	"summary" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_openings" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"campus_id" text,
	"department_id" text,
	"positions" integer DEFAULT 1 NOT NULL,
	"closes_on" date,
	"description" text DEFAULT '' NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_openings_id_school_uq" UNIQUE("id","school_id")
);
--> statement-breakpoint
CREATE TABLE "school_branding" (
	"school_id" text PRIMARY KEY NOT NULL,
	"official_name" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"tax_id" text DEFAULT '' NOT NULL,
	"signatory_name" text DEFAULT '' NOT NULL,
	"signatory_title" text DEFAULT '' NOT NULL,
	"footer" text DEFAULT '' NOT NULL,
	"palette" text DEFAULT 'dore' NOT NULL,
	"slug" text,
	"logo_file_id" text,
	"banner_file_id" text,
	"signature_file_id" text,
	CONSTRAINT "school_branding_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "job_application_documents" ADD CONSTRAINT "job_application_documents_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_application_documents" ADD CONSTRAINT "job_application_documents_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_application_documents" ADD CONSTRAINT "job_application_documents_application_same_school_fk" FOREIGN KEY ("application_id","school_id") REFERENCES "public"."job_applications"("id","school_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_opening_same_school_fk" FOREIGN KEY ("opening_id","school_id") REFERENCES "public"."job_openings"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_staff_same_school_fk" FOREIGN KEY ("staff_id","school_id") REFERENCES "public"."staff"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_interviews" ADD CONSTRAINT "job_interviews_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_interviews" ADD CONSTRAINT "job_interviews_application_same_school_fk" FOREIGN KEY ("application_id","school_id") REFERENCES "public"."job_applications"("id","school_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_campus_same_school_fk" FOREIGN KEY ("campus_id","school_id") REFERENCES "public"."campuses"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_openings" ADD CONSTRAINT "job_openings_department_same_school_fk" FOREIGN KEY ("department_id","school_id") REFERENCES "public"."departments"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_branding" ADD CONSTRAINT "school_branding_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_branding" ADD CONSTRAINT "school_branding_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_branding" ADD CONSTRAINT "school_branding_banner_file_id_files_id_fk" FOREIGN KEY ("banner_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_branding" ADD CONSTRAINT "school_branding_signature_file_id_files_id_fk" FOREIGN KEY ("signature_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_application_documents_application_idx" ON "job_application_documents" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "job_applications_school_idx" ON "job_applications" USING btree ("school_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "job_applications_opening_phone_uq" ON "job_applications" USING btree ("opening_id","phone") WHERE "job_applications"."phone" <> '';--> statement-breakpoint
CREATE INDEX "job_interviews_application_idx" ON "job_interviews" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "job_interviews_date_idx" ON "job_interviews" USING btree ("date");--> statement-breakpoint
CREATE INDEX "job_openings_school_idx" ON "job_openings" USING btree ("school_id");