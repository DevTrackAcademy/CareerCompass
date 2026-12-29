CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" text DEFAULT 'student' NOT NULL,
	"can_view_answers" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email"),
	CONSTRAINT "user_role_check" CHECK ("user"."role" in ('student', 'admin')),
	CONSTRAINT "user_can_view_answers_check" CHECK (not "user"."can_view_answers" or "user"."role" = 'admin')
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_access_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "admin_access_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"admin_user_id" text NOT NULL,
	"student_user_id" text,
	"attempt_id" uuid,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_access_log_action_check" CHECK ("admin_access_log"."action" in ('view_answers'))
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
	"user_id" text NOT NULL,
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
	"mode" text NOT NULL,
	"policy_hash" text NOT NULL,
	"component_hashes" jsonb NOT NULL,
	"content" jsonb NOT NULL,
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
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_access_log" ADD CONSTRAINT "admin_access_log_admin_user_id_user_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_access_log" ADD CONSTRAINT "admin_access_log_student_user_id_user_id_fk" FOREIGN KEY ("student_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_access_log" ADD CONSTRAINT "admin_access_log_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_answer" ADD CONSTRAINT "assessment_answer_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_answer" ADD CONSTRAINT "assessment_answer_release_id_assessment_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."assessment_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempt" ADD CONSTRAINT "assessment_attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempt" ADD CONSTRAINT "assessment_attempt_release_id_assessment_release_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."assessment_release"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_result" ADD CONSTRAINT "assessment_result_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_result_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_result"("attempt_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "admin_access_log_admin_idx" ON "admin_access_log" USING btree ("admin_user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_access_log_student_idx" ON "admin_access_log" USING btree ("student_user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_access_log_attempt_idx" ON "admin_access_log" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "assessment_answer_release_idx" ON "assessment_answer" USING btree ("release_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_attempt_one_active_idx" ON "assessment_attempt" USING btree ("user_id") WHERE "assessment_attempt"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "assessment_attempt_user_created_idx" ON "assessment_attempt" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "assessment_attempt_status_closed_idx" ON "assessment_attempt" USING btree ("status","closed_at");--> statement-breakpoint
CREATE INDEX "assessment_attempt_expiry_idx" ON "assessment_attempt" USING btree ("expires_at") WHERE "assessment_attempt"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "assessment_attempt_release_idx" ON "assessment_attempt" USING btree ("release_id");--> statement-breakpoint
CREATE INDEX "assessment_result_careers_idx" ON "assessment_result" USING gin ("leading_career_ids");--> statement-breakpoint
CREATE INDEX "feedback_type_created_idx" ON "feedback" USING btree ("response_type","created_at");--> statement-breakpoint
CREATE INDEX "feedback_careers_idx" ON "feedback" USING gin ("preferred_career_ids");