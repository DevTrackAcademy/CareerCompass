CREATE TABLE "college" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "college_name_check" CHECK (char_length("college"."name") between 2 and 200),
	CONSTRAINT "college_city_check" CHECK (char_length("college"."city") between 2 and 100),
	CONSTRAINT "college_status_check" CHECK ("college"."status" in ('active', 'suspended'))
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"college_id" uuid,
	"permissions" text[] DEFAULT '{}'::text[] NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "invitation_token_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitation_email_check" CHECK ("invitation"."email" = lower("invitation"."email") and char_length("invitation"."email") <= 254),
	CONSTRAINT "invitation_name_check" CHECK (char_length("invitation"."name") between 1 and 100),
	CONSTRAINT "invitation_role_check" CHECK ("invitation"."role" in ('super_admin', 'college_admin', 'staff')),
	CONSTRAINT "invitation_college_check" CHECK (("invitation"."role" = 'super_admin') = ("invitation"."college_id" is null)),
	CONSTRAINT "invitation_permissions_check" CHECK ("invitation"."permissions" <@ array['students.view', 'students.approve', 'results.view']::text[] and ("invitation"."role" = 'staff' or cardinality("invitation"."permissions") = 0)),
	CONSTRAINT "invitation_closed_check" CHECK (num_nonnulls("invitation"."accepted_at", "invitation"."revoked_at") <= 1)
);
--> statement-breakpoint
CREATE TABLE "student_profile" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"phone_number" text NOT NULL,
	"course" text NOT NULL,
	"department" text NOT NULL,
	"year_of_study" smallint NOT NULL,
	"graduation_year" smallint NOT NULL,
	"roll_number" text,
	"unlisted_college_name" text,
	"terms_version" text NOT NULL,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_profile_phone_check" CHECK ("student_profile"."phone_number" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "student_profile_course_check" CHECK (char_length("student_profile"."course") between 2 and 100),
	CONSTRAINT "student_profile_department_check" CHECK (char_length("student_profile"."department") between 2 and 100),
	CONSTRAINT "student_profile_year_check" CHECK ("student_profile"."year_of_study" between 1 and 6),
	CONSTRAINT "student_profile_graduation_check" CHECK ("student_profile"."graduation_year" between 2000 and 2100),
	CONSTRAINT "student_profile_roll_check" CHECK (char_length("student_profile"."roll_number") between 1 and 50),
	CONSTRAINT "student_profile_unlisted_check" CHECK (char_length("student_profile"."unlisted_college_name") between 2 and 200)
);
--> statement-breakpoint
CREATE TABLE "user_profile" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"college_id" uuid,
	"college_status" text,
	"permissions" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profile_role_check" CHECK ("user_profile"."role" in ('super_admin', 'college_admin', 'staff', 'student')),
	CONSTRAINT "user_profile_status_check" CHECK ("user_profile"."status" in ('active', 'suspended')),
	CONSTRAINT "user_profile_college_status_check" CHECK ("user_profile"."college_status" in ('pending', 'approved', 'rejected')),
	CONSTRAINT "user_profile_college_pair_check" CHECK (("user_profile"."college_id" is null) = ("user_profile"."college_status" is null)),
	CONSTRAINT "user_profile_role_college_check" CHECK (case "user_profile"."role" when 'super_admin' then "user_profile"."college_id" is null when 'student' then true else "user_profile"."college_id" is not null and "user_profile"."college_status" = 'approved' end),
	CONSTRAINT "user_profile_permissions_check" CHECK ("user_profile"."permissions" <@ array['students.view', 'students.approve', 'results.view']::text[] and ("user_profile"."role" = 'staff' or cardinality("user_profile"."permissions") = 0))
);
--> statement-breakpoint
CREATE TABLE "assessment_answer" (
	"attempt_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"release_id" uuid NOT NULL,
	"item_id" text NOT NULL,
	"status" text NOT NULL,
	"category" smallint,
	"option_id" text,
	"answered_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assessment_answer_pk" PRIMARY KEY("attempt_id","position"),
	CONSTRAINT "assessment_answer_item_unique" UNIQUE("attempt_id","item_id"),
	CONSTRAINT "assessment_answer_position_check" CHECK ("assessment_answer"."position" between 0 and 49),
	CONSTRAINT "assessment_answer_status_check" CHECK ("assessment_answer"."status" in ('answered', 'skipped', 'not_tried_yet')),
	CONSTRAINT "assessment_answer_value_check" CHECK (num_nonnulls("assessment_answer"."category", "assessment_answer"."option_id") = case when "assessment_answer"."status" = 'answered' then 1 else 0 end)
);
--> statement-breakpoint
CREATE TABLE "assessment_attempt" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"release_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"seed" text NOT NULL,
	"answer_count" smallint DEFAULT 0 NOT NULL,
	"consent_version" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"answers_purged_at" timestamp with time zone,
	CONSTRAINT "assessment_attempt_number_unique" UNIQUE("user_id","attempt_number"),
	CONSTRAINT "assessment_attempt_status_check" CHECK ("assessment_attempt"."status" in ('in_progress', 'completed', 'stopped_early', 'expired', 'superseded')),
	CONSTRAINT "assessment_attempt_number_check" CHECK ("assessment_attempt"."attempt_number" >= 1),
	CONSTRAINT "assessment_attempt_answer_count_check" CHECK ("assessment_attempt"."answer_count" between 0 and 50),
	CONSTRAINT "assessment_attempt_closed_check" CHECK (("assessment_attempt"."status" = 'in_progress') = ("assessment_attempt"."closed_at" is null)),
	CONSTRAINT "assessment_attempt_purge_check" CHECK ("assessment_attempt"."answers_purged_at" is null or "assessment_attempt"."status" in ('expired', 'superseded'))
);
--> statement-breakpoint
CREATE TABLE "assessment_release" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fingerprint" text NOT NULL,
	"engine_version" text NOT NULL,
	"compatibility_key" text NOT NULL,
	"bank_version" text NOT NULL,
	"mode" text NOT NULL,
	"policy_hash" text NOT NULL,
	"component_hashes" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_release_version_unique" UNIQUE("fingerprint","engine_version"),
	CONSTRAINT "assessment_release_mode_check" CHECK ("assessment_release"."mode" in ('student', 'demonstration'))
);
--> statement-breakpoint
CREATE TABLE "assessment_result" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"result" jsonb NOT NULL,
	"suggests_directions" boolean NOT NULL,
	"leading_career_ids" text[] NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"college_id" uuid,
	"target_user_id" uuid,
	"attempt_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_log_action_check" CHECK ("audit_log"."action" in ('college.create', 'college.suspend', 'college.reinstate', 'invitation.create', 'invitation.revoke', 'invitation.accept', 'user.suspend', 'user.reinstate', 'user.permissions', 'membership.approve', 'membership.reject', 'answers.view'))
);
--> statement-breakpoint
CREATE TABLE "feedback" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"response_type" text NOT NULL,
	"preferred_career_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_response_type_check" CHECK ("feedback"."response_type" in ('aligned', 'partial', 'different', 'general_preference')),
	CONSTRAINT "feedback_notes_check" CHECK (char_length("feedback"."notes") <= 2000)
);
--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_college_id_college_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."college"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_invited_by_user_profile_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user_profile"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profile" ADD CONSTRAINT "student_profile_user_id_user_profile_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_college_id_college_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."college"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_answer" ADD CONSTRAINT "assessment_answer_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_answer" ADD CONSTRAINT "assessment_answer_release_id_assessment_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."assessment_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempt" ADD CONSTRAINT "assessment_attempt_user_id_user_profile_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempt" ADD CONSTRAINT "assessment_attempt_release_id_assessment_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."assessment_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_result" ADD CONSTRAINT "assessment_result_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_user_profile_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user_profile"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_college_id_college_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."college"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_target_user_id_user_profile_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user_profile"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_result_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_result"("attempt_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "college_name_city_idx" ON "college" USING btree (lower("name"),lower("city"));--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_one_open_idx" ON "invitation" USING btree ("email") WHERE "invitation"."accepted_at" is null and "invitation"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "invitation_college_idx" ON "invitation" USING btree ("college_id","created_at");--> statement-breakpoint
CREATE INDEX "invitation_invited_by_idx" ON "invitation" USING btree ("invited_by");--> statement-breakpoint
CREATE INDEX "user_profile_college_idx" ON "user_profile" USING btree ("college_id","role","college_status");--> statement-breakpoint
CREATE INDEX "assessment_answer_release_idx" ON "assessment_answer" USING btree ("release_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_attempt_one_active_idx" ON "assessment_attempt" USING btree ("user_id") WHERE "assessment_attempt"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "assessment_attempt_user_created_idx" ON "assessment_attempt" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "assessment_attempt_status_closed_idx" ON "assessment_attempt" USING btree ("status","closed_at");--> statement-breakpoint
CREATE INDEX "assessment_attempt_expiry_idx" ON "assessment_attempt" USING btree ("expires_at") WHERE "assessment_attempt"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "assessment_attempt_release_idx" ON "assessment_attempt" USING btree ("release_id");--> statement-breakpoint
CREATE INDEX "assessment_result_careers_idx" ON "assessment_result" USING gin ("leading_career_ids");--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "audit_log" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_target_idx" ON "audit_log" USING btree ("target_user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_college_idx" ON "audit_log" USING btree ("college_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_attempt_idx" ON "audit_log" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "feedback_type_created_idx" ON "feedback" USING btree ("response_type","created_at");--> statement-breakpoint
CREATE INDEX "feedback_careers_idx" ON "feedback" USING gin ("preferred_career_ids");