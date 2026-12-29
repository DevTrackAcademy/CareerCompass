ALTER TABLE "invitation" DROP CONSTRAINT "invitation_role_check";--> statement-breakpoint
ALTER TABLE "user_profile" DROP CONSTRAINT "user_profile_role_check";--> statement-breakpoint
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_action_check";--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_role_check" CHECK ("invitation"."role" in ('super_admin', 'staff'));--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_role_check" CHECK ("user_profile"."role" in ('super_admin', 'staff', 'student'));--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_action_check" CHECK ("audit_log"."action" in ('college.create', 'college.suspend', 'college.reinstate', 'invitation.create', 'invitation.revoke', 'invitation.accept', 'user.suspend', 'user.reinstate', 'user.permissions', 'user.college', 'user.remove', 'membership.approve', 'membership.reject', 'answers.view'));