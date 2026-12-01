CREATE TABLE "bug_reports" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid,
	"ip_hash" text NOT NULL,
	"category" text NOT NULL,
	"body" text NOT NULL,
	"page_url" text,
	"user_agent" text,
	"screenshot_key" text,
	"fingerprint" text NOT NULL,
	"duplicate_of" uuid,
	"status" text DEFAULT 'queued' NOT NULL,
	"github_issue_number" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bug_reports_category_check" CHECK ("bug_reports"."category" in ('upload_failed', 'display', 'search', 'social', 'cant_sign_in', 'other')),
	CONSTRAINT "bug_reports_status_check" CHECK ("bug_reports"."status" in ('queued', 'sent', 'duplicate', 'spam', 'held'))
);
--> statement-breakpoint
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_duplicate_of_bug_reports_id_fk" FOREIGN KEY ("duplicate_of") REFERENCES "public"."bug_reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bug_reports_user_idx" ON "bug_reports" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bug_reports_fingerprint_idx" ON "bug_reports" USING btree ("fingerprint","created_at");--> statement-breakpoint
CREATE INDEX "bug_reports_status_created_idx" ON "bug_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "bug_reports_duplicate_of_idx" ON "bug_reports" USING btree ("duplicate_of");