CREATE TABLE "contest_like_signals" (
	"contest_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"ip_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contest_like_signals_entry_id_user_id_pk" PRIMARY KEY("entry_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "contest_entries" ADD COLUMN "cheat_alert" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contest_like_signals" ADD CONSTRAINT "contest_like_signals_contest_id_contests_id_fk" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contest_like_signals" ADD CONSTRAINT "contest_like_signals_entry_id_contest_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."contest_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contest_like_signals" ADD CONSTRAINT "contest_like_signals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contest_like_signals_contest_idx" ON "contest_like_signals" USING btree ("contest_id");--> statement-breakpoint
CREATE INDEX "contest_like_signals_entry_ip_idx" ON "contest_like_signals" USING btree ("entry_id","ip_hash");