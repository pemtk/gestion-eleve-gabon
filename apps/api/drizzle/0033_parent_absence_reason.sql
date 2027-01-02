ALTER TABLE "attendance_records" ADD COLUMN "parent_reason" text;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN "parent_note" text DEFAULT '' NOT NULL;