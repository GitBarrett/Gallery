CREATE TABLE "banned_identities" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"email_hmac" text,
	"oauth_subject_hmacs" text[] DEFAULT '{}'::text[] NOT NULL,
	"reason_ref" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "banned_identities" ADD CONSTRAINT "banned_identities_reason_ref_sanctions_id_fk" FOREIGN KEY ("reason_ref") REFERENCES "public"."sanctions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "banned_identities_email_idx" ON "banned_identities" USING btree ("email_hmac");--> statement-breakpoint
CREATE INDEX "banned_identities_subjects_idx" ON "banned_identities" USING gin ("oauth_subject_hmacs");--> statement-breakpoint
CREATE INDEX "banned_identities_reason_idx" ON "banned_identities" USING btree ("reason_ref");