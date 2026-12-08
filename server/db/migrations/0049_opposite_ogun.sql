CREATE TABLE "secret_progress" (
	"quest_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"current_step" integer DEFAULT 1 NOT NULL,
	"completed_at" timestamp with time zone,
	"show_in_hall" boolean DEFAULT true NOT NULL,
	CONSTRAINT "secret_progress_quest_id_user_id_pk" PRIMARY KEY("quest_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "secret_quests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"title_en" text NOT NULL,
	"title_fr" text NOT NULL,
	"badge_key" text DEFAULT 'secret_keeper' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "secret_quests_slug_unique" UNIQUE("slug"),
	CONSTRAINT "secret_quests_status_check" CHECK ("secret_quests"."status" in ('draft', 'active', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "secret_steps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"quest_id" uuid NOT NULL,
	"step_order" integer NOT NULL,
	"trigger_type" text DEFAULT 'text' NOT NULL,
	"required_context" text,
	"answer_hmac" text NOT NULL,
	"clue_en" text NOT NULL,
	"clue_fr" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "secret_progress" ADD CONSTRAINT "secret_progress_quest_id_secret_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."secret_quests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secret_progress" ADD CONSTRAINT "secret_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secret_steps" ADD CONSTRAINT "secret_steps_quest_id_secret_quests_id_fk" FOREIGN KEY ("quest_id") REFERENCES "public"."secret_quests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "secret_steps_quest_order_unique" ON "secret_steps" USING btree ("quest_id","step_order");