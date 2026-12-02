ALTER TABLE "audit_log" ADD COLUMN "actor_ref" text;
--> statement-breakpoint
-- Purge of an account (US-09.2, Q109, ADR-021): audit_log stays insert-only for the application, which may only run
-- this function. It writes the pseudonym where the account acted (its actor_id is then set to NULL by the deletion)
-- and where it was the target, and drops the social handle a moderation entry recorded.
CREATE FUNCTION pseudonymize_audit(p_user uuid, p_ref text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE audit_log SET actor_ref = p_ref WHERE actor_id = p_user;
  UPDATE audit_log
  SET target_id = p_ref,
      before = CASE WHEN jsonb_typeof(before) = 'object' THEN before - 'handle' ELSE before END
  WHERE target_type IN ('user', 'profile') AND target_id = p_user::text;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION pseudonymize_audit(uuid, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pseudonymize_audit(uuid, text) TO app_rw;
