CREATE TABLE "class_subjects" (
	"school_id" text NOT NULL,
	"class_id" text NOT NULL,
	"subject" text NOT NULL,
	"coefficient" integer NOT NULL,
	CONSTRAINT "class_subjects_class_id_subject_pk" PRIMARY KEY("class_id","subject")
);
--> statement-breakpoint
CREATE TABLE "report_cards" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"student_id" text NOT NULL,
	"year" text NOT NULL,
	"trimester" text NOT NULL,
	"appreciation" text DEFAULT '' NOT NULL,
	"content" jsonb,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "subject_remarks" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"student_id" text NOT NULL,
	"year" text NOT NULL,
	"trimester" text NOT NULL,
	"subject" text NOT NULL,
	"text" text NOT NULL,
	"teacher_id" text
);
--> statement-breakpoint
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_class_same_school_fk" FOREIGN KEY ("class_id","school_id") REFERENCES "public"."classes"("id","school_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_cards" ADD CONSTRAINT "report_cards_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_cards" ADD CONSTRAINT "report_cards_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_remarks" ADD CONSTRAINT "subject_remarks_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_remarks" ADD CONSTRAINT "subject_remarks_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "class_subjects_school_idx" ON "class_subjects" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "report_cards_student_term_uq" ON "report_cards" USING btree ("student_id","year","trimester");--> statement-breakpoint
CREATE INDEX "report_cards_school_idx" ON "report_cards" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subject_remarks_student_term_subject_uq" ON "subject_remarks" USING btree ("student_id","year","trimester","subject");