CREATE TABLE "contest_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"contest_id" uuid NOT NULL,
	"photo_id" uuid,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"rank" integer,
	"disqualify_reason" text,
	"photo_removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contest_entries_status_check" CHECK ("contest_entries"."status" in ('active', 'withdrawn', 'disqualified', 'released'))
);
--> statement-breakpoint
CREATE TABLE "contests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"title_en" text NOT NULL,
	"title_fr" text NOT NULL,
	"description_en" text NOT NULL,
	"description_fr" text NOT NULL,
	"theme" text NOT NULL,
	"banner_photo_id" uuid,
	"banner_luminance" real,
	"criteria" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"blind_vote" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"extended_once" boolean DEFAULT false NOT NULL,
	"judging_ends_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contests_status_check" CHECK ("contests"."status" in ('draft', 'scheduled', 'open', 'judging', 'closed', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "contest_entries" ADD CONSTRAINT "contest_entries_contest_id_contests_id_fk" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contest_entries" ADD CONSTRAINT "contest_entries_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contest_entries" ADD CONSTRAINT "contest_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contests" ADD CONSTRAINT "contests_banner_photo_id_photos_id_fk" FOREIGN KEY ("banner_photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contests" ADD CONSTRAINT "contests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contest_entries_contest_status_idx" ON "contest_entries" USING btree ("contest_id","status");--> statement-breakpoint
CREATE INDEX "contest_entries_contest_user_idx" ON "contest_entries" USING btree ("contest_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contests_slug_unique" ON "contests" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "contests_status_idx" ON "contests" USING btree ("status");