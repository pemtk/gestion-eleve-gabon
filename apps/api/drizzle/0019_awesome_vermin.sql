CREATE TABLE "school_access" (
	"user_id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"profile" text NOT NULL,
	"permissions" text[] NOT NULL,
	"campus_id" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "school_access" ADD CONSTRAINT "school_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_access" ADD CONSTRAINT "school_access_school_id_organizations_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_access" ADD CONSTRAINT "school_access_campus_same_school_fk" FOREIGN KEY ("campus_id","school_id") REFERENCES "public"."campuses"("id","school_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_access_school_idx" ON "school_access" USING btree ("school_id");