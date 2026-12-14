ALTER TABLE "secret_quests" ADD COLUMN "object_name_en" text;--> statement-breakpoint
ALTER TABLE "secret_quests" ADD COLUMN "object_name_fr" text;--> statement-breakpoint
ALTER TABLE "secret_quests" ADD CONSTRAINT "secret_quests_object_name_length" CHECK (char_length("secret_quests"."object_name_en") <= 60 and char_length("secret_quests"."object_name_fr") <= 60);