ALTER TABLE "contests" DROP CONSTRAINT "contests_created_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "legal_versions" DROP CONSTRAINT "legal_versions_published_by_users_id_fk";
--> statement-breakpoint
ALTER TABLE "contests" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_versions" ALTER COLUMN "published_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "contests" ADD CONSTRAINT "contests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_versions" ADD CONSTRAINT "legal_versions_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;