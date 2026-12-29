import { relations } from 'drizzle-orm';
import { assessmentAnswer, assessmentAttempt, assessmentRelease, assessmentResult, feedback } from './assessment.js';
import { college, studentProfile, userProfile } from './people.js';

export const userProfileRelations = relations(userProfile, ({ one, many }) => ({
  college: one(college, { fields: [userProfile.collegeId], references: [college.id] }),
  student: one(studentProfile),
  attempts: many(assessmentAttempt),
}));

export const studentProfileRelations = relations(studentProfile, ({ one }) => ({
  profile: one(userProfile, { fields: [studentProfile.userId], references: [userProfile.userId] }),
}));

export const assessmentReleaseRelations = relations(assessmentRelease, ({ many }) => ({
  attempts: many(assessmentAttempt),
  answers: many(assessmentAnswer),
}));

export const assessmentAttemptRelations = relations(assessmentAttempt, ({ one, many }) => ({
  owner: one(userProfile, { fields: [assessmentAttempt.userId], references: [userProfile.userId] }),
  release: one(assessmentRelease, { fields: [assessmentAttempt.releaseId], references: [assessmentRelease.id] }),
  answers: many(assessmentAnswer),
  result: one(assessmentResult),
}));

export const assessmentAnswerRelations = relations(assessmentAnswer, ({ one }) => ({
  attempt: one(assessmentAttempt, { fields: [assessmentAnswer.attemptId], references: [assessmentAttempt.id] }),
  release: one(assessmentRelease, { fields: [assessmentAnswer.releaseId], references: [assessmentRelease.id] }),
}));

export const assessmentResultRelations = relations(assessmentResult, ({ one }) => ({
  attempt: one(assessmentAttempt, { fields: [assessmentResult.attemptId], references: [assessmentAttempt.id] }),
  feedback: one(feedback),
}));

export const feedbackRelations = relations(feedback, ({ one }) => ({
  result: one(assessmentResult, { fields: [feedback.attemptId], references: [assessmentResult.attemptId] }),
}));
