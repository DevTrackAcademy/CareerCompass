-- A student can change an answer while the survey is in progress. The row is then replaced, together with later answers
-- whose question is no longer asked (replaceAnswers in store.js). So answers can now also be deleted while their attempt is
-- in progress. Everything else stays: no answer is ever updated, the answers of a finished survey cannot be deleted, and
-- neither can a result.
CREATE OR REPLACE FUNCTION "public"."protect_attempt_record"() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  attempt_status text;
BEGIN
  SELECT "status" INTO attempt_status FROM "assessment_attempt" WHERE "id" = OLD."attempt_id";
  IF FOUND AND (TG_TABLE_NAME = 'assessment_result' OR attempt_status NOT IN ('in_progress', 'expired', 'superseded')) THEN
    RAISE EXCEPTION '% rows of a % attempt cannot be deleted', TG_TABLE_NAME, attempt_status USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN OLD;
END;
$$;
