CREATE TABLE "student_contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"student_id" text NOT NULL,
	"name" text NOT NULL,
	"relation" text NOT NULL,
	"phone" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "number" text;--> statement-breakpoint
-- Élèves déjà inscrits : matricule attribué par école, dans l'ordre alphabétique.
UPDATE "students" s SET "number" = 'E-' || lpad(r.rank::text, greatest(4, length(r.rank::text)), '0') FROM (SELECT "id", row_number() OVER (PARTITION BY "school_id" ORDER BY "last_name", "first_name", "id") AS rank FROM "students") r WHERE r."id" = s."id";--> statement-breakpoint
ALTER TABLE "students" ALTER COLUMN "number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "sex" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "birth_date" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "birth_place" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_contacts" ADD CONSTRAINT "student_contacts_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_contacts" ADD CONSTRAINT "student_contacts_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_contacts_student_idx" ON "student_contacts" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_contacts_school_phone_idx" ON "student_contacts" USING btree ("school_id","phone");--> statement-breakpoint
CREATE UNIQUE INDEX "students_school_number_uq" ON "students" USING btree ("school_id","number");