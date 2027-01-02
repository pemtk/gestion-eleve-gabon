CREATE TABLE "fee_classes" (
	"school_id" text NOT NULL,
	"fee_id" text NOT NULL,
	"class_id" text NOT NULL,
	CONSTRAINT "fee_classes_fee_id_class_id_pk" PRIMARY KEY("fee_id","class_id")
);
--> statement-breakpoint
CREATE TABLE "fee_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"student_id" text NOT NULL,
	"receipt" integer NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"left_after" numeric(14, 2) NOT NULL,
	"paid_on" text NOT NULL,
	"method" text NOT NULL,
	"account" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"payer" text DEFAULT '' NOT NULL,
	"author_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancel_reason" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fees" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"year" text NOT NULL,
	"label" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"due_on" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fees_id_school_uq" UNIQUE("id","school_id")
);
--> statement-breakpoint
CREATE TABLE "student_fees" (
	"school_id" text NOT NULL,
	"student_id" text NOT NULL,
	"fee_id" text NOT NULL,
	"discount" numeric(14, 2) DEFAULT '0' NOT NULL,
	"discount_reason" text DEFAULT '' NOT NULL,
	CONSTRAINT "student_fees_student_id_fee_id_pk" PRIMARY KEY("student_id","fee_id")
);
--> statement-breakpoint
ALTER TABLE "fee_classes" ADD CONSTRAINT "fee_classes_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_classes" ADD CONSTRAINT "fee_classes_fee_same_school_fk" FOREIGN KEY ("fee_id","school_id") REFERENCES "public"."fees"("id","school_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_classes" ADD CONSTRAINT "fee_classes_class_same_school_fk" FOREIGN KEY ("class_id","school_id") REFERENCES "public"."classes"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fees" ADD CONSTRAINT "fees_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_fee_same_school_fk" FOREIGN KEY ("fee_id","school_id") REFERENCES "public"."fees"("id","school_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_payments_school_receipt_uq" ON "fee_payments" USING btree ("school_id","receipt");--> statement-breakpoint
CREATE INDEX "fee_payments_student_idx" ON "fee_payments" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "fee_payments_school_day_idx" ON "fee_payments" USING btree ("school_id","paid_on");--> statement-breakpoint
CREATE INDEX "fees_school_year_idx" ON "fees" USING btree ("school_id","year");--> statement-breakpoint
CREATE INDEX "student_fees_school_idx" ON "student_fees" USING btree ("school_id");