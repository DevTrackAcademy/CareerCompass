-- Rules that Drizzle's schema cannot express. Written by hand.

-- Releases never change and are never deleted.
CREATE FUNCTION "refuse_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows cannot be changed (%)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "assessment_release_immutable" BEFORE UPDATE OR DELETE ON "assessment_release"
  FOR EACH ROW EXECUTE FUNCTION "refuse_change"();
--> statement-breakpoint
CREATE TRIGGER "assessment_release_no_truncate" BEFORE TRUNCATE ON "assessment_release"
  FOR EACH STATEMENT EXECUTE FUNCTION "refuse_change"();
--> statement-breakpoint

-- Answers and results are written once.
CREATE TRIGGER "assessment_answer_no_update" BEFORE UPDATE ON "assessment_answer"
  FOR EACH ROW EXECUTE FUNCTION "refuse_change"();
--> statement-breakpoint
CREATE TRIGGER "assessment_result_no_update" BEFORE UPDATE ON "assessment_result"
  FOR EACH ROW EXECUTE FUNCTION "refuse_change"();
--> statement-breakpoint

-- They can be deleted together with the whole attempt or account. While the attempt exists, only the answers of
-- expired and superseded attempts can be removed, and results cannot.
CREATE FUNCTION "protect_attempt_record"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  attempt_status text;
BEGIN
  SELECT "status" INTO attempt_status FROM "assessment_attempt" WHERE "id" = OLD."attempt_id";
  IF FOUND AND (TG_TABLE_NAME = 'assessment_result' OR attempt_status NOT IN ('expired', 'superseded')) THEN
    RAISE EXCEPTION '% rows of a % attempt cannot be deleted', TG_TABLE_NAME, attempt_status USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "assessment_answer_protect_delete" BEFORE DELETE ON "assessment_answer"
  FOR EACH ROW EXECUTE FUNCTION "protect_attempt_record"();
--> statement-breakpoint
CREATE TRIGGER "assessment_result_protect_delete" BEFORE DELETE ON "assessment_result"
  FOR EACH ROW EXECUTE FUNCTION "protect_attempt_record"();
--> statement-breakpoint

-- The access log is only added to. The one allowed change clears a link when a student or attempt is deleted.
CREATE FUNCTION "protect_access_log"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW."id" = OLD."id"
    AND NEW."admin_user_id" = OLD."admin_user_id"
    AND NEW."action" = OLD."action"
    AND NEW."created_at" = OLD."created_at"
    AND (NEW."student_user_id" IS NULL OR NEW."student_user_id" IS NOT DISTINCT FROM OLD."student_user_id")
    AND (NEW."attempt_id" IS NULL OR NEW."attempt_id" IS NOT DISTINCT FROM OLD."attempt_id")
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'admin_access_log rows cannot be changed (%)', TG_OP USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "admin_access_log_append_only" BEFORE UPDATE OR DELETE ON "admin_access_log"
  FOR EACH ROW EXECUTE FUNCTION "protect_access_log"();
--> statement-breakpoint
CREATE TRIGGER "admin_access_log_no_truncate" BEFORE TRUNCATE ON "admin_access_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "refuse_change"();
