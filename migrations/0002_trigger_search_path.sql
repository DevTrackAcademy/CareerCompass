-- Deleting a user in Neon Auth also deletes that person's rows here. Neon Auth's database role looks for tables only in
-- the schema neon_auth, so our trigger functions must say where their own tables are.
ALTER FUNCTION "public"."refuse_change"() SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER FUNCTION "public"."protect_attempt_record"() SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER FUNCTION "public"."protect_audit_log"() SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER FUNCTION "public"."keep_owner"() SET search_path = public, pg_temp;
