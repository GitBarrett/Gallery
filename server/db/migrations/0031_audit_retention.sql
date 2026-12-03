-- Retention of the audit log (2 years, 03-architecture.md § Crons, T-57a, ADR-021): audit_log stays insert-only for
-- the application, which may only run this function. No parameter: it can never delete a younger entry.
CREATE FUNCTION purge_audit_log() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  DELETE FROM audit_log WHERE created_at < now() - interval '2 years';
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION purge_audit_log() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION purge_audit_log() TO app_rw;
