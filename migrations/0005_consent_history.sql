CREATE TABLE "student_consent" (
	"user_id" uuid NOT NULL,
	"terms_version" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_consent_pk" PRIMARY KEY("user_id","terms_version"),
	CONSTRAINT "student_consent_version_check" CHECK (char_length("student_consent"."terms_version") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "student_consent" ADD CONSTRAINT "student_consent_user_id_user_profile_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profile"("user_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

-- Written by hand from here on. The acceptance that each student has given so far moves to the new table, with its time,
-- and their surveys point to it. Only then do the old columns go.
INSERT INTO "student_consent" ("user_id", "terms_version", "accepted_at")
  SELECT "user_id", "terms_version", "terms_accepted_at" FROM "student_profile";
--> statement-breakpoint
ALTER TABLE "assessment_attempt" ADD COLUMN "terms_version" text;
--> statement-breakpoint
UPDATE "assessment_attempt" SET "terms_version" = "student_profile"."terms_version"
  FROM "student_profile" WHERE "student_profile"."user_id" = "assessment_attempt"."user_id";
--> statement-breakpoint
ALTER TABLE "assessment_attempt" ALTER COLUMN "terms_version" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "assessment_attempt" ADD CONSTRAINT "assessment_attempt_consent_fk" FOREIGN KEY ("user_id","terms_version") REFERENCES "public"."student_consent"("user_id","terms_version") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "student_profile" DROP COLUMN "terms_version";
--> statement-breakpoint
ALTER TABLE "student_profile" DROP COLUMN "terms_accepted_at";
--> statement-breakpoint

-- A consent is never changed, and goes only together with the whole account.
CREATE FUNCTION "protect_consent"() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "user_profile" WHERE "user_id" = OLD."user_id") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'student_consent rows cannot be changed (%)', TG_OP USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "student_consent_append_only" BEFORE UPDATE OR DELETE ON "student_consent"
  FOR EACH ROW EXECUTE FUNCTION "protect_consent"();
--> statement-breakpoint
CREATE TRIGGER "student_consent_no_truncate" BEFORE TRUNCATE ON "student_consent"
  FOR EACH STATEMENT EXECUTE FUNCTION "refuse_change"();
