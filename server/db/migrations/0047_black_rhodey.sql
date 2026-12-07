CREATE TABLE "legal_versions" (
	"version" text PRIMARY KEY NOT NULL,
	"summary_en" text NOT NULL,
	"summary_fr" text NOT NULL,
	"effective_at" timestamp with time zone NOT NULL,
	"published_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "legal_versions" ADD CONSTRAINT "legal_versions_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;