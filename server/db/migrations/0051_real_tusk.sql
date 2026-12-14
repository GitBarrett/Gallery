ALTER TABLE "secret_quests" ADD COLUMN "intro_en" text;--> statement-breakpoint
ALTER TABLE "secret_quests" ADD COLUMN "intro_fr" text;--> statement-breakpoint
ALTER TABLE "secret_quests" ADD CONSTRAINT "secret_quests_intro_length" CHECK (char_length("secret_quests"."intro_en") <= 1000 and char_length("secret_quests"."intro_fr") <= 1000);