CREATE TABLE "installation" (
	"key" text PRIMARY KEY NOT NULL,
	"installation_id" text NOT NULL,
	"license_code" text,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "licenses" (
	"id" text PRIMARY KEY NOT NULL,
	"installation_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"code" text NOT NULL,
	"decision" text DEFAULT 'Active' NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "licenses_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"issued_by" text
);
--> statement-breakpoint
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "licenses_installation_idx" ON "licenses" USING btree ("installation_id","number");