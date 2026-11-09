import { z } from "zod";

export const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const bcryptPasswordSchema = z.string().min(12).max(128).refine(
  (value) => Buffer.byteLength(value, "utf8") <= 72,
  "Password cannot exceed 72 bytes.",
);
export const passwordSchema = bcryptPasswordSchema;
export const signupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: bcryptPasswordSchema,
});
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128).refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password cannot exceed 72 bytes.",
  ),
});
export const resetRequestSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  email: emailSchema,
  otp: z.string().regex(/^\d{6}$/),
  password: passwordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password cannot exceed 72 bytes.",
  ),
  password: passwordSchema,
});
export const contentSchema = z.object({
  slug: z.string().trim().min(1).max(180).regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
  title: z.string().trim().min(1).max(240),
  data: z.record(z.string(), z.unknown()).default({}),
  published: z.boolean().default(false),
  accessLevel: z.enum(["free", "premium"]).optional(),
});
export const adminUserUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["student", "admin"]).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide a name or role to update.");
export const communityPostSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("question"),
    title: z.string().trim().min(5).max(200),
    body: z.string().trim().min(10).max(10_000),
    course: z.string().trim().max(180).optional().default(""),
    courseSlug: z.string().trim().max(180).regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/).optional(),
    sectionNumber: z.number().int().positive().optional(),
    sectionTitle: z.string().trim().max(180).optional(),
    lessonId: z.string().trim().max(180).optional(),
    lessonTitle: z.string().trim().max(180).optional(),
  }),
  z.object({
    kind: z.literal("feed"),
    body: z.string().trim().min(1).max(5000),
  }),
  z.object({
    kind: z.literal("message"),
    body: z.string().trim().min(1).max(2000),
    channel: z.string().regex(/^[a-z][a-z0-9_-]{0,59}$/),
  }),
]);
export const communityCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export const quizAnswerSchema = z.object({
  itemId: z.string().trim().min(1).max(180),
  questionIndex: z.number().int().nonnegative(),
  answerIndex: z.number().int().nonnegative(),
});
export const exerciseSubmissionSchema = z.object({
  text: z.string().trim().max(20_000).optional().default(""),
  attachmentId: z.string().uuid().optional(),
}).refine((value) => value.text.length > 0 || Boolean(value.attachmentId), "Provide text or attach a file.");
export const exerciseGradeSchema = z.object({
  marksAwarded: z.number().nonnegative(),
  feedback: z.string().trim().max(5000).optional().default(""),
});
export const examAttemptSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.array(z.union([z.number().int().nonnegative(), z.boolean(), z.string().max(5000), z.null()])),
});
export const examGradeSchema = z.object({
  questionMarks: z.array(z.number().nonnegative()),
  feedback: z.string().trim().max(5000).optional().default(""),
});
export const communityReactionSchema = z.object({
  reaction: z.enum(["like", "vote"]),
  active: z.boolean(),
});
export const billingPlanSchema = z.object({
  planId: z.enum(["monthly", "quarterly", "annual", "lifetime"]),
});
export const stateSchema = z.object({ value: z.unknown() });
export const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  subject: z.string().trim().max(180).optional().default(""),
  message: z.string().trim().min(10).max(10_000),
});
export const careerQuizSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  answers: z.record(z.string().regex(/^\d{1,2}$/), z.string().trim().min(1).max(150))
    .refine((value) => Object.keys(value).length === 8, "Answer all eight career questions."),
  match: z.object({
    title: z.string().trim().min(2).max(100),
    href: z.string().regex(/^\/career-paths?\/[a-z0-9-]+$/),
  }),
});

export function parseBody(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const error = new Error(result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
    error.status = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return result.data;
}
