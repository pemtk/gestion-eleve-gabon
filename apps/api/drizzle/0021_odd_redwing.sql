CREATE TABLE "pay_adjustments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"period_id" text NOT NULL,
	"staff_id" text NOT NULL,
	"label" text NOT NULL,
	"gain" boolean NOT NULL,
	"taxable" boolean NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"author_id" text,
	"position" integer GENERATED ALWAYS AS IDENTITY (sequence name "pay_adjustments_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1)
);
--> statement-breakpoint
CREATE TABLE "pay_item_people" (
	"school_id" text NOT NULL,
	"item_id" text NOT NULL,
	"staff_id" text NOT NULL,
	"amount" numeric(14, 2),
	CONSTRAINT "pay_item_people_item_id_staff_id_pk" PRIMARY KEY("item_id","staff_id")
);
--> statement-breakpoint
CREATE TABLE "pay_items" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"method" text NOT NULL,
	"amount" numeric(14, 2),
	"rate" numeric(7, 4),
	"employer_rate" numeric(7, 4),
	"ceiling" numeric(14, 2),
	"taxable" boolean DEFAULT true NOT NULL,
	"brackets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"everyone" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pay_items_id_school_uq" UNIQUE("id","school_id")
);
--> statement-breakpoint
CREATE TABLE "payroll_periods" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"month" text NOT NULL,
	"status" text DEFAULT 'Brouillon' NOT NULL,
	"without_contract" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"validated_by" text,
	"closed_by" text,
	"closed_at" timestamp with time zone,
	CONSTRAINT "payroll_periods_id_school_uq" UNIQUE("id","school_id")
);
--> statement-breakpoint
CREATE TABLE "payroll_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"period_id" text NOT NULL,
	"reason" text NOT NULL,
	"net" numeric(14, 2) NOT NULL,
	"payslips" jsonb NOT NULL,
	"author_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payslips" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"period_id" text NOT NULL,
	"staff_id" text NOT NULL,
	"reference" text NOT NULL,
	"number" text NOT NULL,
	"name" text NOT NULL,
	"job_title" text NOT NULL,
	"contract_reference" text NOT NULL,
	"contract_type" text NOT NULL,
	"pay_mode" text NOT NULL,
	"lines" jsonb NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"gross" numeric(14, 2) NOT NULL,
	"taxable_base" numeric(14, 2) NOT NULL,
	"deductions" numeric(14, 2) NOT NULL,
	"net" numeric(14, 2) NOT NULL,
	"employer" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "staff_leaves" ADD COLUMN "unpaid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pay_adjustments" ADD CONSTRAINT "pay_adjustments_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_adjustments" ADD CONSTRAINT "pay_adjustments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_adjustments" ADD CONSTRAINT "pay_adjustments_period_same_school_fk" FOREIGN KEY ("period_id","school_id") REFERENCES "public"."payroll_periods"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_adjustments" ADD CONSTRAINT "pay_adjustments_staff_same_school_fk" FOREIGN KEY ("staff_id","school_id") REFERENCES "public"."staff"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_item_people" ADD CONSTRAINT "pay_item_people_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_item_people" ADD CONSTRAINT "pay_item_people_item_same_school_fk" FOREIGN KEY ("item_id","school_id") REFERENCES "public"."pay_items"("id","school_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_item_people" ADD CONSTRAINT "pay_item_people_staff_same_school_fk" FOREIGN KEY ("staff_id","school_id") REFERENCES "public"."staff"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_items" ADD CONSTRAINT "pay_items_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_validated_by_users_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_revisions" ADD CONSTRAINT "payroll_revisions_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_revisions" ADD CONSTRAINT "payroll_revisions_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_revisions" ADD CONSTRAINT "payroll_revisions_period_same_school_fk" FOREIGN KEY ("period_id","school_id") REFERENCES "public"."payroll_periods"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_period_same_school_fk" FOREIGN KEY ("period_id","school_id") REFERENCES "public"."payroll_periods"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_staff_same_school_fk" FOREIGN KEY ("staff_id","school_id") REFERENCES "public"."staff"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pay_adjustments_period_idx" ON "pay_adjustments" USING btree ("period_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pay_items_school_name_uq" ON "pay_items" USING btree ("school_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_periods_school_month_uq" ON "payroll_periods" USING btree ("school_id","month");--> statement-breakpoint
CREATE INDEX "payroll_revisions_period_idx" ON "payroll_revisions" USING btree ("period_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payslips_period_staff_uq" ON "payslips" USING btree ("period_id","staff_id");--> statement-breakpoint
CREATE INDEX "payslips_staff_idx" ON "payslips" USING btree ("staff_id");