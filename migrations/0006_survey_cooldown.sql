CREATE TABLE "assessment_exception" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempt_id" uuid,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "assessment_exception_attempt_unique" UNIQUE("attempt_id"),
	CONSTRAINT "assessment_exception_reason_check" CHECK (char_length("assessment_exception"."reason") between 5 and 300),
	CONSTRAINT "assessment_exception_closed_check" CHECK (num_nonnulls("assessment_exception"."attempt_id", "assessment_exception"."revoked_at") <= 1)
);
--> statement-breakpoint
CREATE TABLE "assessment_setting" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"cooldown_days" smallint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_setting_one_row_check" CHECK ("assessment_setting"."id" = 1),
	CONSTRAINT "assessment_setting_cooldown_check" CHECK ("assessment_setting"."cooldown_days" between 0 and 365)
);
--> statement-breakpoint
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_action_check";--> statement-breakpoint
ALTER TABLE "assessment_exception" ADD CONSTRAINT "assessment_exception_user_id_user_profile_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profile"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_exception" ADD CONSTRAINT "assessment_exception_attempt_id_assessment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."assessment_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_exception_one_open_idx" ON "assessment_exception" USING btree ("user_id") WHERE "assessment_exception"."attempt_id" is null and "assessment_exception"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "assessment_exception_user_idx" ON "assessment_exception" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_action_check" CHECK ("audit_log"."action" in ('college.create', 'college.suspend', 'college.reinstate', 'invitation.create', 'invitation.revoke', 'invitation.accept', 'user.suspend', 'user.reinstate', 'user.permissions', 'user.college', 'user.remove', 'membership.approve', 'membership.reject', 'answers.view', 'cooldown.change', 'exception.grant', 'exception.revoke', 'exception.use'));