ALTER TABLE "users" ADD COLUMN "faction" text;--> statement-breakpoint
ALTER TABLE "photos" DROP COLUMN "alt_text";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_faction_check" CHECK ("users"."faction" in ('alliance', 'horde'));