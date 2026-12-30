CREATE TABLE "timetable_cancellations" (
	"id" serial PRIMARY KEY NOT NULL,
	"entry_id" text NOT NULL,
	"date" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timetable_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"class_id" text NOT NULL,
	"subject" text NOT NULL,
	"teacher_id" text,
	"day_of_week" integer,
	"date" text,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"room" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "timetable_cancellations" ADD CONSTRAINT "timetable_cancellations_entry_id_timetable_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."timetable_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_class_same_school_fk" FOREIGN KEY ("class_id","school_id") REFERENCES "public"."classes"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_teacher_same_school_fk" FOREIGN KEY ("teacher_id","school_id") REFERENCES "public"."teachers"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "timetable_cancellations_entry_date_uq" ON "timetable_cancellations" USING btree ("entry_id","date");--> statement-breakpoint
CREATE INDEX "timetable_entries_school_idx" ON "timetable_entries" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "timetable_entries_class_idx" ON "timetable_entries" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "timetable_entries_teacher_idx" ON "timetable_entries" USING btree ("teacher_id");