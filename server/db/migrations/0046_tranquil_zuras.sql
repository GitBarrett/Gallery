ALTER TABLE "donations" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "donor_email" text;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;