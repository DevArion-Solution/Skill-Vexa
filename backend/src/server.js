import { randomUUID } from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { inTransaction, pool } from "./db.js";
import { asyncHandler, errorHandler, HttpError } from "./errors.js";
import { adminUserUpdateSchema, billingPlanSchema, careerQuizSchema, changePasswordSchema, communityCommentSchema, communityPostSchema, communityReactionSchema, contactSchema, contentSchema, examAttemptSchema, examGradeSchema, exerciseGradeSchema, exerciseSubmissionSchema, loginSchema, parseBody, quizAnswerSchema, resetPasswordSchema, resetRequestSchema, signupSchema, stateSchema } from "./validation.js";
import { inspectMediaUpload } from "./services/media.js";
import {
  clearSessionCookie,
  changePassword,
  createEmailVerification,
  createUser,
  findUser,
  login,
  requestPasswordOtp,
  resendVerificationByEmail,
  resetPassword,
  setSessionCookie,
  signInWithGoogle,
  verifyEmail,
  verifySession,
} from "./services/auth.js";
import { sendEmail } from "./services/mail.js";
import { beginGoogleAuthorization, exchangeGoogleAuthorizationCode, GOOGLE_STATE_COOKIE, verifyGoogleAuthorizationState } from "./services/googleOAuth.js";
import { createBillingPortalSession, createCheckoutSession, getBillingSummary, hasActivePaidSubscription, processStripeWebhook } from "./services/billing.js";
import { cloudinaryMediaMetadata, cloudinarySignature, deleteCloudinaryAsset, getCloudinaryAsset } from "./services/cloudinary.js";

const app = express();
function publicContentData(data, type, isAdmin) {
  if (isAdmin || !["course", "public-course"].includes(type) || !Array.isArray(data?.curriculum)) return data;
  return {
    ...data,
    curriculum: data.curriculum.map((section) => ({
      ...section,
      items: Array.isArray(section.items) ? section.items.map((item) => {
        if (!["quiz", "exam"].includes(item.type) || !Array.isArray(item.questions)) return item;
        return {
          ...item,
          questions: item.questions.map(({ answer, correctAnswer, ...question }) => question),
        };
      }) : [],
    })),
  };
}

async function getAccessibleCourse(typeValue, slug, user) {
  const type = routeParam(typeValue, "content type");
  if (!["course", "public-course"].includes(type)) {
    throw new HttpError(404, "Course not found.", "NOT_FOUND");
  }
  const result = await pool.query(
    `SELECT slug, title, data, access_level
     FROM content_items WHERE content_type = $1 AND slug = $2 AND ($3 OR published = true)`,
    [type, slug, user.role === "admin"],
  );
  if (!result.rowCount) throw new HttpError(404, "Course not found.", "NOT_FOUND");
  const course = result.rows[0];
  if (
    course.access_level === "premium" &&
    user.role !== "admin" &&
    !(await hasActivePaidSubscription(user.id))
  ) {
    throw new HttpError(403, "An active paid subscription is required to access this course.", "PREMIUM_SUBSCRIPTION_REQUIRED");
  }
  return { ...course, type };
}

function findCurriculumItem(data, itemId, expectedType) {
  return (Array.isArray(data?.curriculum) ? data.curriculum : [])
    .flatMap((section) => Array.isArray(section.items) ? section.items : [])
    .find((item) => item.id === itemId && item.type === expectedType);
}

function validateCourseAssessments(data) {
  for (const section of Array.isArray(data.curriculum) ? data.curriculum : []) {
    for (const item of Array.isArray(section.items) ? section.items : []) {
      if (item.type === "exercise") {
        const maximum = Number(item.maximumMarks);
        const passing = Number(item.passingMarks);
        if (
          typeof item.title !== "string" || !item.title.trim() ||
          typeof item.instructions !== "string" || !item.instructions.trim() ||
          !["text", "file", "text_file"].includes(item.submissionType) ||
          !Number.isFinite(maximum) || maximum <= 0 ||
          !Number.isFinite(passing) || passing < 0 || passing > maximum ||
          (item.deadline && !Number.isFinite(Date.parse(item.deadline))) ||
          !Array.isArray(item.evaluationCriteria) ||
          !Array.isArray(item.resources)
        ) {
          throw new HttpError(400, `Exercise "${item.title || item.id}" is missing valid instructions, submission settings, marks, deadline, criteria, or resources.`, "INVALID_EXERCISE");
        }
      }
      if (item.type === "exam") {
        const questions = item.questions;
        const totalMarks = Array.isArray(questions)
          ? questions.reduce((sum, question) => sum + Number(question.marks), 0)
          : 0;
        const validQuestions = Array.isArray(questions) && questions.length > 0 && questions.every((question) => {
          if (typeof question.question !== "string" || !question.question.trim() ||
              !Number.isFinite(Number(question.marks)) || Number(question.marks) <= 0) return false;
          if (question.type === "mcq") {
            return Array.isArray(question.options) && question.options.length >= 2 &&
              question.options.every((option) => typeof option === "string" && option.trim()) &&
              Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length;
          }
          if (question.type === "true_false") return typeof question.answer === "boolean";
          return question.type === "short_answer" && typeof question.answer === "string";
        });
        const start = item.startAt ? Date.parse(item.startAt) : null;
        const end = item.endAt ? Date.parse(item.endAt) : null;
        const passing = Number(item.passingMarks);
        if (
          typeof item.title !== "string" || !item.title.trim() ||
          typeof item.instructions !== "string" || !item.instructions.trim() ||
          !Number.isInteger(Number(item.durationMinutes)) || Number(item.durationMinutes) < 1 ||
          !validQuestions || !Number.isFinite(passing) || passing < 0 || passing > totalMarks ||
          (item.startAt && !Number.isFinite(start)) || (item.endAt && !Number.isFinite(end)) ||
          (start !== null && end !== null && start >= end)
        ) {
          throw new HttpError(400, `Exam "${item.title || item.id}" is missing valid instructions, timing, passing marks, schedule, or questions.`, "INVALID_EXAM");
        }
      }
    }
  }
}

const allowedOrigins = new Set([
  config.FRONTEND_URL.replace(/\/$/, ""),
  ...(config.NODE_ENV === "development" ? ["http://localhost:3000", "http://127.0.0.1:3000"] : []),
]);

if (config.isProduction) app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin.replace(/\/$/, ""))) return callback(null, true);
    return callback(new HttpError(403, "This origin is not allowed.", "ORIGIN_NOT_ALLOWED"));
  },
  credentials: true,
}));
app.post("/api/billing/webhook", express.raw({ type: "application/json", limit: "1mb" }), asyncHandler(async (req, res) => {
  const result = await processStripeWebhook(req.body, req.get("stripe-signature"));
  res.json(result);
}));
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && !allowedOrigins.has(origin.replace(/\/$/, "")) && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next(new HttpError(403, "This origin is not allowed.", "ORIGIN_NOT_ALLOWED"));
  }
  return next();
});
app.use(express.json({ limit: "1mb", strict: true }));
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
});

const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Try again later.", code: "RATE_LIMITED" },
});
const contactLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many submissions. Try again later.", code: "RATE_LIMITED" },
});

async function authenticate(req, res, next) {
  const token = req.cookies?.skillvexa_session || readCookie(req.headers.cookie, "skillvexa_session");
  if (!token) return next(new HttpError(401, "Please log in to continue.", "UNAUTHENTICATED"));
  let claims;
  try {
    claims = verifySession(token);
  } catch {
    return next(new HttpError(401, "Your session has expired. Please log in again.", "INVALID_SESSION"));
  }
  const result = await pool.query("SELECT token_version FROM users WHERE id = $1", [claims.sub]);
  if (!result.rowCount || claims.ver !== result.rows[0].token_version) {
    return next(new HttpError(401, "Your session has expired. Please log in again.", "INVALID_SESSION"));
  }
  req.user = { id: claims.sub, role: claims.role };
  return next();
}

function optionalAuthenticate(req, res, next) {
  const token = req.cookies?.skillvexa_session || readCookie(req.headers.cookie, "skillvexa_session");
  if (!token) return next();
  let claims;
  try {
    claims = verifySession(token);
  } catch {
    return next();
  }
  pool.query("SELECT token_version FROM users WHERE id = $1", [claims.sub])
    .then((result) => {
      if (result.rowCount && claims.ver === result.rows[0].token_version) {
        req.user = { id: claims.sub, role: claims.role };
      }
      return next();
    })
    .catch(next);
}

function readCookie(header, name) {
  const item = header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return item ? item.slice(name.length + 1) : null;
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return next(new HttpError(403, "Administrator access is required.", "FORBIDDEN"));
  return next();
}

function routeParam(value, label) {
  if (typeof value !== "string" || !/^[a-z][a-z0-9_-]{0,59}$/.test(value)) {
    throw new HttpError(400, `Invalid ${label}.`, "INVALID_PARAMETER");
  }
  return value;
}

function stateKeyParam(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9:_-]{1,120}$/.test(value)) {
    throw new HttpError(400, "Invalid state key.", "VALIDATION_ERROR");
  }
  return value;
}

function uuidParam(value, label) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new HttpError(400, `Invalid ${label}.`, "INVALID_PARAMETER");
  }
  return value;
}

function readUpload(req, maxBytes) {
  let fileName;
  try {
    fileName = decodeURIComponent(req.get("x-file-name") || "");
  } catch {
    throw new HttpError(400, "The uploaded file name is invalid.", "INVALID_FILE");
  }
  const buffer = req.body;
  const mimeType = req.get("x-file-type") || "";
  const metadata = inspectMediaUpload({ buffer, mimeType, fileName, maxBytes });
  return { buffer, metadata };
}

async function storeMedia({ queryable = pool, ownerId, courseType = null, courseSlug = null, buffer, metadata }) {
  const id = randomUUID();
  const secureUrl = `/api/media/${id}`;
  const result = await queryable.query(
    `INSERT INTO media_assets(
       id, owner_id, public_id, secure_url, resource_type, file_name,
       mime_type, byte_size, sha256, content, course_type, course_slug
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (course_type, course_slug, sha256)
       WHERE course_type IS NOT NULL AND sha256 IS NOT NULL
     DO UPDATE SET file_name = media_assets.file_name
     RETURNING id, secure_url, file_name, mime_type, byte_size, resource_type, created_at`,
    [
      id,
      ownerId,
      id,
      secureUrl,
      metadata.resourceType,
      metadata.fileName,
      metadata.mimeType,
      metadata.byteSize,
      metadata.sha256,
      buffer,
      courseType,
      courseSlug,
    ],
  );
  const asset = result.rows[0];
  return {
    id: asset.id,
    url: asset.secure_url,
    fileName: asset.file_name,
    mimeType: asset.mime_type,
    byteSize: Number(asset.byte_size),
    resourceType: asset.resource_type,
    createdAt: asset.created_at,
  };
}

async function storeCloudinaryMedia({ queryable = pool, ownerId, courseType, courseSlug, metadata }) {
  const id = randomUUID();
  const result = await queryable.query(
    `INSERT INTO media_assets(
       id, owner_id, public_id, secure_url, provider_url, resource_type, file_name,
       mime_type, byte_size, sha256, content, course_type, course_slug, storage_provider
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, NULL, $10, $11, 'cloudinary')
     ON CONFLICT (public_id) DO UPDATE SET file_name = EXCLUDED.file_name
       WHERE media_assets.storage_provider = 'cloudinary'
         AND media_assets.course_type IS NOT DISTINCT FROM EXCLUDED.course_type
         AND media_assets.course_slug IS NOT DISTINCT FROM EXCLUDED.course_slug
     RETURNING id, secure_url, file_name, mime_type, byte_size, resource_type, created_at`,
    [
      id,
      ownerId,
      metadata.publicId,
      `/api/media/${id}`,
      metadata.secureUrl,
      metadata.resourceType,
      metadata.fileName,
      metadata.mimeType,
      metadata.byteSize,
      courseType,
      courseSlug,
    ],
  );
  if (!result.rowCount) throw new HttpError(409, "This Cloudinary file is already attached elsewhere.", "MEDIA_IN_USE");
  const asset = result.rows[0];
  return {
    id: asset.id,
    url: `/api/media/${asset.id}`,
    fileName: asset.file_name,
    mimeType: asset.mime_type,
    byteSize: Number(asset.byte_size),
    resourceType: asset.resource_type,
    createdAt: asset.created_at,
  };
}

app.get("/api/health", asyncHandler(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
}));

app.post("/api/auth/signup", authLimit, asyncHandler(async (req, res) => {
  const body = parseBody(signupSchema, req.body);
  const user = await createUser(body);
  try {
    await createEmailVerification(user);
    res.status(201).json({
      message: "Account created. Check your email for the verification link.",
      verificationEmailSent: true,
    });
  } catch (error) {
    if (!["EMAIL_DELIVERY_FAILED", "EMAIL_NOT_CONFIGURED"].includes(error?.code)) throw error;
    res.status(201).json({
      message: "Your account was created, but we couldn't send the verification email. Try creating your account again later with the same details, or log in to resend the email.",
      verificationEmailSent: false,
    });
  }
}));

app.post("/api/auth/login", authLimit, asyncHandler(async (req, res) => {
  const user = await login(parseBody(loginSchema, req.body));
  setSessionCookie(res, user);
  const { sessionVersion, ...publicUser } = user;
  res.json({ user: publicUser });
}));

app.get("/api/auth/google", asyncHandler(async (req, res) => {
  let authorization;
  try {
    authorization = beginGoogleAuthorization(req.query.next);
  } catch (error) {
    if (error?.code !== "GOOGLE_OAUTH_NOT_CONFIGURED") throw error;
    const loginUrl = new URL("/login", config.FRONTEND_URL);
    loginUrl.searchParams.set("oauthError", "not_configured");
    return res.redirect(loginUrl.toString());
  }
  const { url, stateCookie } = authorization;
  res.cookie(GOOGLE_STATE_COOKIE, stateCookie, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    path: "/api/auth/google/callback",
    maxAge: 10 * 60 * 1000,
  });
  res.redirect(url);
}));

app.get("/api/auth/google/callback", asyncHandler(async (req, res) => {
  const cookie = readCookie(req.headers.cookie, GOOGLE_STATE_COOKIE);
  const statePayload = verifyGoogleAuthorizationState(cookie, req.query.state);
  res.clearCookie(GOOGLE_STATE_COOKIE, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    path: "/api/auth/google/callback",
  });
  const loginUrl = new URL("/login", config.FRONTEND_URL);
  if (!statePayload) {
    loginUrl.searchParams.set("oauthError", "invalid_state");
    return res.redirect(loginUrl.toString());
  }
  if (typeof req.query.error === "string") {
    loginUrl.searchParams.set("oauthError", "cancelled");
    return res.redirect(loginUrl.toString());
  }
  if (typeof req.query.code !== "string" || req.query.code.length > 2000) {
    loginUrl.searchParams.set("oauthError", "invalid_response");
    return res.redirect(loginUrl.toString());
  }
  try {
    const identity = await exchangeGoogleAuthorizationCode(req.query.code, statePayload);
    const user = await signInWithGoogle(identity);
    setSessionCookie(res, user);
    return res.redirect(new URL(statePayload.next, config.FRONTEND_URL).toString());
  } catch (error) {
    console.error("Google OAuth callback failed", { code: error?.code || "GOOGLE_AUTH_FAILED" });
    loginUrl.searchParams.set("oauthError", error?.code === "GOOGLE_ACCOUNT_LINKED" ? "account_linked" : "google_failed");
    return res.redirect(loginUrl.toString());
  }
}));

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

app.get("/api/auth/me", authenticate, asyncHandler(async (req, res) => {
  const user = await findUser(req.user.id);
  if (!user) throw new HttpError(401, "Your account is no longer available.", "USER_NOT_FOUND");
  res.json({ user });
}));

app.post("/api/auth/verify-email", authLimit, asyncHandler(async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  if (token.length < 20 || token.length > 200) throw new HttpError(400, "Verification link is invalid.", "INVALID_TOKEN");
  await verifyEmail(token);
  res.json({ message: "Email address verified. You can now log in." });
}));

app.post("/api/auth/verification/resend", authLimit, asyncHandler(async (req, res) => {
  const { email } = parseBody(resetRequestSchema, req.body);
  await resendVerificationByEmail(email);
  res.json({ message: "If the account needs verification, a new link has been sent." });
}));

app.post("/api/auth/password/otp", authLimit, asyncHandler(async (req, res) => {
  const { email } = parseBody(resetRequestSchema, req.body);
  await requestPasswordOtp(email);
  res.json({ message: "If an account exists for that email, a reset code has been sent." });
}));

app.post("/api/auth/password/reset", authLimit, asyncHandler(async (req, res) => {
  const body = parseBody(resetPasswordSchema, req.body);
  await resetPassword(body);
  res.json({ message: "Password updated. You can now log in." });
}));

app.get("/api/auth/profile", authenticate, asyncHandler(async (req, res) => {
  const user = await findUser(req.user.id);
  if (!user) throw new HttpError(404, "Account not found.", "USER_NOT_FOUND");
  res.json({ user });
}));

app.patch("/api/auth/profile", authenticate, asyncHandler(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (name.length < 2 || name.length > 100) throw new HttpError(400, "Name must be between 2 and 100 characters.", "VALIDATION_ERROR");
  const result = await pool.query(
    `UPDATE users SET full_name = $1, updated_at = now()
     WHERE id = $2 RETURNING id, email, full_name AS name, role, avatar_url, email_verified_at, created_at`,
    [name, req.user.id],
  );
  res.json({ user: result.rows[0] });
}));

app.post("/api/auth/avatar", authenticate, asyncHandler(async (req, res) => {
  const assetId = uuidParam(req.body?.assetId, "media asset id");
  const asset = await pool.query(
    `SELECT secure_url FROM media_assets
     WHERE id = $1 AND owner_id = $2 AND resource_type = 'image'
       AND (content IS NOT NULL OR storage_provider = 'cloudinary')`,
    [assetId, req.user.id],
  );
  if (!asset.rowCount) throw new HttpError(404, "Verified profile image not found.", "MEDIA_NOT_FOUND");
  const result = await pool.query(
    `UPDATE users SET avatar_url = $1, updated_at = now()
     WHERE id = $2 RETURNING id, email, full_name, role, avatar_url, email_verified_at, created_at`,
    [asset.rows[0].secure_url, req.user.id],
  );
  res.json({ user: result.rows[0] });
}));

app.patch("/api/auth/password", authenticate, asyncHandler(async (req, res) => {
  const body = parseBody(changePasswordSchema, req.body);
  if (body.currentPassword === body.password) {
    throw new HttpError(400, "Choose a password you have not used before.", "PASSWORD_UNCHANGED");
  }
  const user = await changePassword(req.user.id, body);
  setSessionCookie(res, user);
  const { sessionVersion, ...publicUser } = user;
  res.json({ user: publicUser, message: "Password updated." });
}));

app.get("/api/content/:type", optionalAuthenticate, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 200, 1), 500);
  const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const canReadPremium = req.user?.role === "admin" ||
    (req.user ? await hasActivePaidSubscription(req.user.id) : false);
  const result = await pool.query(
    `SELECT slug AS id, title, data, access_level, updated_at
     FROM content_items
     WHERE content_type = $1 AND published = true
       AND ($4 OR access_level = 'free')
       AND ($2 = '' OR title ILIKE '%' || $2 || '%' OR data::text ILIKE '%' || $2 || '%')
     ORDER BY title LIMIT $3`,
    [type, search, limit, canReadPremium],
  );
  res.json({
    items: result.rows.map((row) => ({
      ...publicContentData(row.data, type, req.user?.role === "admin"),
      id: row.id,
      title: row.title,
      accessLevel: row.access_level,
      updatedAt: row.updated_at,
    })),
  });
}));

app.post("/api/content/:type/:slug/quiz/answer", authenticate, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  if (!["course", "public-course"].includes(type)) {
    throw new HttpError(404, "Course not found.", "NOT_FOUND");
  }
  const { itemId, questionIndex, answerIndex } = parseBody(quizAnswerSchema, req.body);
  const result = await pool.query(
    `SELECT data, access_level FROM content_items
     WHERE content_type = $1 AND slug = $2 AND published = true`,
    [type, req.params.slug],
  );
  if (!result.rowCount) throw new HttpError(404, "Course not found.", "NOT_FOUND");
  const course = result.rows[0];
  if (
    course.access_level === "premium" &&
    req.user.role !== "admin" &&
    !(await hasActivePaidSubscription(req.user.id))
  ) {
    throw new HttpError(403, "An active paid subscription is required to access this course.", "PREMIUM_SUBSCRIPTION_REQUIRED");
  }
  const quiz = (Array.isArray(course.data.curriculum) ? course.data.curriculum : [])
    .flatMap((section) => Array.isArray(section.items) ? section.items : [])
    .find((item) => item.id === itemId && item.type === "quiz");
  const question = Array.isArray(quiz?.questions) ? quiz.questions[questionIndex] : null;
  if (!question || !Array.isArray(question.options) || !Number.isInteger(question.answer) ||
      question.answer < 0 || question.answer >= question.options.length ||
      answerIndex >= question.options.length) {
    throw new HttpError(404, "Quiz question not found.", "QUIZ_QUESTION_NOT_FOUND");
  }
  res.json({
    correct: answerIndex === question.answer,
    correctIndex: question.answer,
    correctAnswer: question.options[question.answer],
    explanation: question.explanation || "",
  });
}));

app.post("/api/content/:type/:slug/exercises/:itemId/submission-file", authenticate,
  express.raw({ type: "application/octet-stream", limit: "10mb" }), asyncHandler(async (req, res) => {
    const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
    const itemId = req.params.itemId;
    const exercise = findCurriculumItem(course.data, itemId, "exercise");
    if (!exercise) throw new HttpError(404, "Exercise not found.", "EXERCISE_NOT_FOUND");
    if (!["file", "text_file"].includes(exercise.submissionType || "text")) {
      throw new HttpError(400, "This exercise does not accept file submissions.", "FILE_SUBMISSION_NOT_ALLOWED");
    }
    if (exercise.deadline && Date.parse(exercise.deadline) < Date.now()) {
      throw new HttpError(409, "The exercise submission deadline has passed.", "SUBMISSION_DEADLINE_PASSED");
    }
    const upload = readUpload(req, 10_000_000);
    const attachment = await storeMedia({
      ownerId: req.user.id,
      buffer: upload.buffer,
      metadata: upload.metadata,
    });
    res.status(201).json({ attachment });
  }));

app.post("/api/content/:type/:slug/exercises/:itemId/submissions", authenticate, asyncHandler(async (req, res) => {
  const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
  const exercise = findCurriculumItem(course.data, req.params.itemId, "exercise");
  if (!exercise) throw new HttpError(404, "Exercise not found.", "EXERCISE_NOT_FOUND");
  if (exercise.deadline && Date.parse(exercise.deadline) < Date.now()) {
    throw new HttpError(409, "The exercise submission deadline has passed.", "SUBMISSION_DEADLINE_PASSED");
  }
  const submission = parseBody(exerciseSubmissionSchema, req.body);
  const submissionType = exercise.submissionType || "text";
  if (submissionType === "text" && submission.attachmentId) {
    throw new HttpError(400, "This exercise accepts text submissions only.", "FILE_SUBMISSION_NOT_ALLOWED");
  }
  if (submissionType === "file" && !submission.attachmentId) {
    throw new HttpError(400, "Attach a file to submit this exercise.", "FILE_REQUIRED");
  }
  if (submissionType === "file" && submission.text) {
    throw new HttpError(400, "This exercise accepts file submissions only.", "TEXT_SUBMISSION_NOT_ALLOWED");
  }
  let attachmentId = null;
  if (submission.attachmentId) {
    const asset = await pool.query(
      `SELECT id FROM media_assets
       WHERE id = $1 AND owner_id = $2 AND content IS NOT NULL`,
      [submission.attachmentId, req.user.id],
    );
    if (!asset.rowCount) throw new HttpError(400, "The selected attachment is unavailable.", "INVALID_ATTACHMENT");
    attachmentId = asset.rows[0].id;
  }
  const result = await pool.query(
    `INSERT INTO exercise_submissions(
       content_type, course_slug, item_id, user_id, submission_text, attachment_id
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, item_id AS "itemId", submission_text AS text, attachment_id AS "attachmentId",
       status, marks_awarded AS "marksAwarded", feedback, submitted_at AS "submittedAt"`,
    [course.type, course.slug, req.params.itemId, req.user.id, submission.text, attachmentId],
  );
  res.status(201).json({ submission: result.rows[0] });
}));

app.get("/api/content/:type/:slug/exercises/:itemId/submissions", authenticate, asyncHandler(async (req, res) => {
  const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
  if (!findCurriculumItem(course.data, req.params.itemId, "exercise")) {
    throw new HttpError(404, "Exercise not found.", "EXERCISE_NOT_FOUND");
  }
  const result = await pool.query(
    `SELECT s.id, s.item_id AS "itemId", s.submission_text AS text,
            s.status, s.marks_awarded::float8 AS "marksAwarded", s.feedback,
            s.submitted_at AS "submittedAt", s.graded_at AS "gradedAt",
            u.full_name AS learner, u.email AS "learnerEmail",
            CASE WHEN m.id IS NULL THEN NULL ELSE jsonb_build_object(
              'id', m.id, 'url', m.secure_url, 'fileName', m.file_name, 'mimeType', m.mime_type
            ) END AS attachment
     FROM exercise_submissions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN media_assets m ON m.id = s.attachment_id
     WHERE s.content_type = $1 AND s.course_slug = $2 AND s.item_id = $3
       AND ($4 OR s.user_id = $5)
     ORDER BY s.submitted_at DESC LIMIT 200`,
    [course.type, course.slug, req.params.itemId, req.user.role === "admin", req.user.id],
  );
  res.json({ items: result.rows });
}));

app.patch("/api/admin/content/:type/:slug/exercises/:itemId/submissions/:submissionId/grade",
  authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
    const exercise = findCurriculumItem(course.data, req.params.itemId, "exercise");
    if (!exercise) throw new HttpError(404, "Exercise not found.", "EXERCISE_NOT_FOUND");
    const { marksAwarded, feedback } = parseBody(exerciseGradeSchema, req.body);
    const maximumMarks = Number(exercise.maximumMarks);
    if (!Number.isFinite(maximumMarks) || marksAwarded > maximumMarks) {
      throw new HttpError(400, "Awarded marks cannot exceed the exercise maximum.", "INVALID_GRADE");
    }
    const result = await pool.query(
      `UPDATE exercise_submissions
       SET status = 'graded', marks_awarded = $1, feedback = $2, grader_id = $3, graded_at = now()
       WHERE id = $4 AND content_type = $5 AND course_slug = $6 AND item_id = $7
       RETURNING id, status, marks_awarded::float8 AS "marksAwarded", feedback, graded_at AS "gradedAt"`,
      [marksAwarded, feedback, req.user.id, req.params.submissionId, course.type, course.slug, req.params.itemId],
    );
    if (!result.rowCount) throw new HttpError(404, "Exercise submission not found.", "SUBMISSION_NOT_FOUND");
    res.json({ submission: result.rows[0] });
  }));

app.post("/api/content/:type/:slug/exams/:itemId/attempts", authenticate, asyncHandler(async (req, res) => {
  const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
  const exam = findCurriculumItem(course.data, req.params.itemId, "exam");
  if (!exam) throw new HttpError(404, "Exam not found.", "EXAM_NOT_FOUND");
  const now = Date.now();
  if (exam.startAt && Date.parse(exam.startAt) > now) {
    throw new HttpError(409, "This exam is not open yet.", "EXAM_NOT_OPEN");
  }
  if (exam.endAt && Date.parse(exam.endAt) < now) {
    throw new HttpError(409, "The exam window has closed.", "EXAM_CLOSED");
  }
  const questions = Array.isArray(exam.questions) ? exam.questions : [];
  if (!questions.length || questions.some((question) => !(Number(question.marks) > 0))) {
    throw new HttpError(400, "This exam is not configured with valid questions and marks.", "INVALID_EXAM");
  }
  const totalMarks = questions.reduce((sum, question) => sum + Number(question.marks), 0);
  const result = await inTransaction(async (client) => {
    const resumed = await client.query(
      `SELECT id, started_at, answers FROM course_exam_attempts
       WHERE content_type = $1 AND course_slug = $2 AND item_id = $3
         AND user_id = $4 AND status = 'in_progress'
       ORDER BY started_at DESC LIMIT 1 FOR UPDATE`,
      [course.type, course.slug, req.params.itemId, req.user.id],
    );
    if (resumed.rowCount) return resumed.rows[0];
    const created = await client.query(
      `INSERT INTO course_exam_attempts(
         content_type, course_slug, item_id, user_id, answers, score, total_marks, status, started_at
       )
       VALUES ($1, $2, $3, $4, '[]'::jsonb, 0, $5, 'in_progress', now())
       ON CONFLICT (content_type, course_slug, item_id, user_id)
         WHERE status = 'in_progress' DO NOTHING
       RETURNING id, started_at, answers`,
      [course.type, course.slug, req.params.itemId, req.user.id, totalMarks],
    );
    if (created.rowCount) return created.rows[0];
    const active = await client.query(
      `SELECT id, started_at, answers FROM course_exam_attempts
       WHERE content_type = $1 AND course_slug = $2 AND item_id = $3
         AND user_id = $4 AND status = 'in_progress'
       ORDER BY started_at DESC LIMIT 1`,
      [course.type, course.slug, req.params.itemId, req.user.id],
    );
    return active.rows[0];
  });
  res.status(201).json({
    attemptId: result.id,
    startedAt: result.started_at,
    answers: result.answers,
    durationMinutes: Number(exam.durationMinutes) || 0,
    endAt: exam.endAt || null,
    title: exam.title,
    instructions: exam.instructions || "",
    questions: questions.map(({ answer, correctAnswer, ...question }) => question),
  });
}));

app.patch("/api/content/:type/:slug/exams/:itemId/attempts/:attemptId", authenticate, asyncHandler(async (req, res) => {
  const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
  const exam = findCurriculumItem(course.data, req.params.itemId, "exam");
  if (!exam) throw new HttpError(404, "Exam not found.", "EXAM_NOT_FOUND");
  const { answers } = parseBody(examAttemptSchema, { ...req.body, attemptId: req.params.attemptId });
  const questions = Array.isArray(exam.questions) ? exam.questions : [];
  if (answers.length !== questions.length || answers.some((answer, index) => {
    const question = questions[index];
    if (answer === null) return false;
    if (question.type === "mcq") return !Number.isInteger(answer) || answer < 0 || answer >= question.options.length;
    if (question.type === "true_false") return typeof answer !== "boolean";
    return typeof answer !== "string";
  })) {
    throw new HttpError(400, "Provide one valid answer for each exam question.", "INVALID_EXAM_ANSWERS");
  }
  const result = await pool.query(
    `UPDATE course_exam_attempts
     SET answers = $1::jsonb
     WHERE id = $2 AND content_type = $3 AND course_slug = $4 AND item_id = $5
       AND user_id = $6 AND status = 'in_progress'
       AND started_at + ($7::int * interval '1 minute') >= now()
       AND ($8::timestamptz IS NULL OR $8::timestamptz >= now())
     RETURNING id, answers`,
    [
      JSON.stringify(answers),
      req.params.attemptId,
      course.type,
      course.slug,
      req.params.itemId,
      req.user.id,
      Number(exam.durationMinutes),
      exam.endAt || null,
    ],
  );
  if (!result.rowCount) throw new HttpError(409, "This exam attempt is no longer active.", "ATTEMPT_NOT_ACTIVE");
  res.json({ attemptId: result.rows[0].id, answers: result.rows[0].answers });
}));

app.get("/api/content/:type/:slug/exams/:itemId/attempts", authenticate, asyncHandler(async (req, res) => {
  const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
  const exam = findCurriculumItem(course.data, req.params.itemId, "exam");
  if (!exam) throw new HttpError(404, "Exam not found.", "EXAM_NOT_FOUND");
  const result = await pool.query(
    `SELECT a.id, a.user_id AS "userId", u.full_name AS learner,
            a.answers, a.score::float8 AS score, a.total_marks::float8 AS "totalMarks", a.status, a.passed,
            a.feedback, a.started_at AS "startedAt", a.submitted_at AS "submittedAt",
            a.graded_at AS "gradedAt"
     FROM course_exam_attempts a JOIN users u ON u.id = a.user_id
     WHERE a.content_type = $1 AND a.course_slug = $2 AND a.item_id = $3
       AND ($4 OR a.user_id = $5)
     ORDER BY a.submitted_at DESC LIMIT 100`,
    [course.type, course.slug, req.params.itemId, req.user.role === "admin", req.user.id],
  );
  res.json({
    items: result.rows.map((attempt) => (
      attempt.status !== "in_progress" && (req.user.role === "admin" || attempt.userId === req.user.id)
        ? { ...attempt, questions: exam.questions }
        : attempt
    )),
  });
}));

app.post("/api/content/:type/:slug/exams/:itemId/submit", authenticate, asyncHandler(async (req, res) => {
  const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
  const exam = findCurriculumItem(course.data, req.params.itemId, "exam");
  if (!exam) throw new HttpError(404, "Exam not found.", "EXAM_NOT_FOUND");
  const { attemptId, answers: submittedAnswers } = parseBody(examAttemptSchema, req.body);
  let answers = submittedAnswers;
  const questions = Array.isArray(exam.questions) ? exam.questions : [];
  if (!questions.length || answers.length !== questions.length || answers.some((answer, index) => {
    const question = questions[index];
    if (answer === null) return false;
    if (question.type === "mcq") return !Number.isInteger(answer) || answer < 0 || answer >= question.options.length;
    if (question.type === "true_false") return typeof answer !== "boolean";
    return typeof answer !== "string";
  })) {
    throw new HttpError(400, "Provide one valid answer for each exam question.", "INVALID_EXAM_ANSWERS");
  }
  const attempt = await pool.query(
    `SELECT id, started_at, status, answers FROM course_exam_attempts
     WHERE id = $1 AND content_type = $2 AND course_slug = $3 AND item_id = $4 AND user_id = $5`,
    [attemptId, course.type, course.slug, req.params.itemId, req.user.id],
  );
  if (!attempt.rowCount) throw new HttpError(404, "Exam attempt not found.", "ATTEMPT_NOT_FOUND");
  if (attempt.rows[0].status !== "in_progress") {
    throw new HttpError(409, "This exam attempt has already been submitted.", "ATTEMPT_ALREADY_SUBMITTED");
  }
  const durationMs = Math.max(0, Number(exam.durationMinutes) || 0) * 60_000;
  const examDeadline = Math.min(
    durationMs ? new Date(attempt.rows[0].started_at).getTime() + durationMs : Number.POSITIVE_INFINITY,
    exam.endAt ? Date.parse(exam.endAt) : Number.POSITIVE_INFINITY,
  );
  if (Date.now() > examDeadline) answers = attempt.rows[0].answers;
  const totalMarks = questions.reduce((sum, question) => sum + Number(question.marks), 0);
  let score = 0;
  let needsManualGrading = false;
  questions.forEach((question, index) => {
    if (question.type === "short_answer") {
      needsManualGrading = true;
      return;
    }
    const correct = question.type === "true_false"
      ? answers[index] === question.answer
      : answers[index] === Number(question.answer);
    if (correct) score += Number(question.marks);
  });
  const passingMarks = Number.isFinite(Number(exam.passingMarks)) ? Number(exam.passingMarks) : totalMarks * 0.6;
  const status = needsManualGrading ? "submitted" : "graded";
  const result = await pool.query(
    `UPDATE course_exam_attempts
     SET answers = $1::jsonb, score = $2, status = $3,
         passed = $4,
         submitted_at = now()
     WHERE id = $5 AND status = 'in_progress'
     RETURNING id, answers, score::float8 AS score, total_marks::float8 AS "totalMarks", status, passed,
       submitted_at AS "submittedAt"`,
    [JSON.stringify(answers), score, status, status === "graded" ? score >= passingMarks : null, attemptId],
  );
  if (!result.rowCount) throw new HttpError(409, "This exam attempt has already been submitted.", "ATTEMPT_ALREADY_SUBMITTED");
  res.json({
    attempt: {
      ...result.rows[0],
      questions: questions.map((question) => ({ ...question })),
      pendingManualGrading: needsManualGrading,
    },
  });
}));

app.patch("/api/admin/content/:type/:slug/exams/:itemId/attempts/:attemptId/grade",
  authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const course = await getAccessibleCourse(req.params.type, req.params.slug, req.user);
    const exam = findCurriculumItem(course.data, req.params.itemId, "exam");
    if (!exam) throw new HttpError(404, "Exam not found.", "EXAM_NOT_FOUND");
    const { questionMarks, feedback } = parseBody(examGradeSchema, req.body);
    const questions = Array.isArray(exam.questions) ? exam.questions : [];
    if (questionMarks.length !== questions.length || questionMarks.some((marks, index) => marks > Number(questions[index].marks))) {
      throw new HttpError(400, "Each question grade must be within its configured mark limit.", "INVALID_GRADE");
    }
    const result = await inTransaction(async (client) => {
      const attempt = await client.query(
        `SELECT answers, status FROM course_exam_attempts
       WHERE id = $1 AND content_type = $2 AND course_slug = $3 AND item_id = $4
       FOR UPDATE`,
        [req.params.attemptId, course.type, course.slug, req.params.itemId],
      );
      if (!attempt.rowCount) throw new HttpError(404, "Exam attempt not found.", "ATTEMPT_NOT_FOUND");
      if (attempt.rows[0].status !== "submitted") {
        throw new HttpError(409, "Only submitted exam attempts can be graded.", "ATTEMPT_NOT_READY_FOR_GRADING");
      }
      const answers = attempt.rows[0].answers;
      const actualMarks = questions.map((question, index) => {
        if (question.type === "short_answer") return questionMarks[index];
        const correct = question.type === "true_false"
          ? answers[index] === question.answer
          : answers[index] === Number(question.answer);
        return correct ? Number(question.marks) : 0;
      });
      const score = actualMarks.reduce((sum, marks) => sum + marks, 0);
      const totalMarks = questions.reduce((sum, question) => sum + Number(question.marks), 0);
      const passingMarks = Number.isFinite(Number(exam.passingMarks)) ? Number(exam.passingMarks) : totalMarks * 0.6;
      const graded = await client.query(
        `UPDATE course_exam_attempts SET score = $1, status = 'graded', passed = $2,
         feedback = $3, grader_id = $4, graded_at = now()
       WHERE id = $5 AND status = 'submitted'
       RETURNING id, score::float8 AS score, total_marks::float8 AS "totalMarks", status, passed,
         feedback, graded_at AS "gradedAt"`,
        [score, score >= passingMarks, feedback, req.user.id, req.params.attemptId],
      );
      if (!graded.rowCount) throw new HttpError(409, "This exam attempt has already been graded.", "ATTEMPT_ALREADY_GRADED");
      return graded.rows[0];
    });
    res.json({ attempt: result });
  }));

app.get("/api/content/:type/:slug", optionalAuthenticate, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  const slug = req.params.slug;
  const result = await pool.query(
    `SELECT slug AS id, title, data, access_level, updated_at
     FROM content_items WHERE content_type = $1 AND slug = $2 AND published = true`,
    [type, slug],
  );
  if (!result.rowCount) throw new HttpError(404, "Content not found.", "NOT_FOUND");
  const row = result.rows[0];
  if (
    row.access_level === "premium" &&
    req.user?.role !== "admin" &&
    !(req.user && await hasActivePaidSubscription(req.user.id))
  ) {
    throw new HttpError(403, "An active paid subscription is required to access this content.", "PREMIUM_SUBSCRIPTION_REQUIRED");
  }
  res.json({
    item: {
      ...publicContentData(row.data, type, req.user?.role === "admin"),
      id: row.id,
      title: row.title,
      accessLevel: row.access_level,
      updatedAt: row.updated_at,
    },
  });
}));

app.get("/api/me/state", authenticate, asyncHandler(async (req, res) => {
  const result = await pool.query("SELECT state_key AS key, value, updated_at FROM user_state WHERE user_id = $1", [req.user.id]);
  res.json({ items: result.rows });
}));

app.get("/api/me/state/:key", authenticate, asyncHandler(async (req, res) => {
  const key = stateKeyParam(req.params.key);
  const result = await pool.query("SELECT value FROM user_state WHERE user_id = $1 AND state_key = $2", [req.user.id, key]);
  if (!result.rowCount) throw new HttpError(404, "Saved state not found.", "NOT_FOUND");
  res.json({ value: result.rows[0].value });
}));

app.put("/api/me/state/:key", authenticate, asyncHandler(async (req, res) => {
  const key = stateKeyParam(req.params.key);
  const { value } = parseBody(stateSchema, req.body);
  const result = await pool.query(
    `INSERT INTO user_state(user_id, state_key, value) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT(user_id, state_key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING value, updated_at`,
    [req.user.id, key, JSON.stringify(value)],
  );
  res.json(result.rows[0]);
}));

app.delete("/api/me/state/:key", authenticate, asyncHandler(async (req, res) => {
  await pool.query("DELETE FROM user_state WHERE user_id = $1 AND state_key = $2", [req.user.id, stateKeyParam(req.params.key)]);
  res.status(204).end();
}));

app.get("/api/billing/me", authenticate, asyncHandler(async (req, res) => {
  res.json(await getBillingSummary(req.user.id));
}));

app.post("/api/billing/checkout", authenticate, asyncHandler(async (req, res) => {
  const { planId } = parseBody(billingPlanSchema, req.body);
  res.json(await createCheckoutSession(req.user.id, planId));
}));

app.post("/api/billing/portal", authenticate, asyncHandler(async (req, res) => {
  res.json(await createBillingPortalSession(req.user.id));
}));

app.get("/api/me/enrollments", authenticate, asyncHandler(async (req, res) => {
  const canReadPremium = req.user.role === "admin" || await hasActivePaidSubscription(req.user.id);
  const result = await pool.query(
    `SELECT e.content_type, e.content_slug, e.status, e.enrolled_at, c.title, c.data
     FROM enrollments e LEFT JOIN content_items c
       ON c.content_type = e.content_type AND c.slug = e.content_slug
     WHERE e.user_id = $1 AND ($2 OR c.access_level = 'free')
     ORDER BY e.enrolled_at DESC`,
    [req.user.id, canReadPremium],
  );
  res.json({
    items: result.rows.map((row) => ({
      ...row,
      data: row.data ? publicContentData(row.data, row.content_type, req.user.role === "admin") : row.data,
    })),
  });
}));

app.post("/api/me/enrollments", authenticate, asyncHandler(async (req, res) => {
  const type = req.body?.contentType;
  const slug = req.body?.contentSlug;
  if (!["course", "career-track", "project"].includes(type) || typeof slug !== "string" || slug.length > 180) {
    throw new HttpError(400, "A valid content type and slug are required.", "VALIDATION_ERROR");
  }
  const content = await pool.query(
    "SELECT access_level FROM content_items WHERE content_type = $1 AND slug = $2 AND published = true",
    [type, slug],
  );
  if (!content.rowCount) throw new HttpError(404, "Content not found.", "NOT_FOUND");
  if (
    content.rows[0].access_level === "premium" &&
    req.user.role !== "admin" &&
    !(await hasActivePaidSubscription(req.user.id))
  ) {
    throw new HttpError(403, "An active paid subscription is required to enroll in this content.", "PREMIUM_SUBSCRIPTION_REQUIRED");
  }
  const result = await pool.query(
    `INSERT INTO enrollments(user_id, content_type, content_slug)
     VALUES ($1, $2, $3) ON CONFLICT(user_id, content_type, content_slug) DO UPDATE SET status = 'active'
     RETURNING content_type, content_slug, status, enrolled_at`,
    [req.user.id, type, slug],
  );
  res.status(201).json({ enrollment: result.rows[0] });
}));

const communityPostSelect = `
  SELECT p.id, p.kind, p.title, p.course, p.course_slug AS "courseSlug",
         p.section_number AS "sectionNumber", p.section_title AS "sectionTitle",
         p.lesson_id AS "lessonId", p.lesson_title AS "lessonTitle",
         p.channel_slug, p.body, p.created_at,
         u.full_name AS author,
         (SELECT count(*)::int FROM community_reactions r
          WHERE r.post_id = p.id AND r.reaction = CASE WHEN p.kind = 'question' THEN 'vote' ELSE 'like' END) AS reactions,
         (SELECT count(*)::int FROM community_comments c WHERE c.post_id = p.id) AS answers,
         EXISTS (SELECT 1 FROM community_reactions r
                 WHERE r.post_id = p.id AND r.user_id = $1
                   AND r.reaction = CASE WHEN p.kind = 'question' THEN 'vote' ELSE 'like' END) AS reacted,
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
             'id', c.id, 'text', c.body, 'author', commenter.full_name,
             'isAdmin', commenter.role = 'admin', 'created_at', c.created_at
           ) ORDER BY c.created_at ASC)
           FROM community_comments c JOIN users commenter ON commenter.id = c.author_id
           WHERE c.post_id = p.id
         ), '[]'::jsonb) AS comments
  FROM community_posts p JOIN users u ON u.id = p.author_id`;

app.get("/api/community/posts", authenticate, asyncHandler(async (req, res) => {
  const kind = req.query.kind;
  if (!["question", "feed", "message"].includes(kind)) {
    throw new HttpError(400, "A valid community post kind is required.", "VALIDATION_ERROR");
  }
  const channel = kind === "message" ? routeParam(req.query.channel, "channel") : null;
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 200);
  const ordering = kind === "message" ? "ASC" : "DESC";
  const result = await pool.query(
    `${communityPostSelect}
     WHERE p.kind = $2 AND ($3::text IS NULL OR p.channel_slug = $3)
     ORDER BY p.created_at ${ordering} LIMIT $4`,
    [req.user.id, kind, channel, limit],
  );
  res.json({ items: result.rows });
}));

app.post("/api/community/posts", authenticate, asyncHandler(async (req, res) => {
  const post = parseBody(communityPostSchema, req.body);
  let course = null;
  if (post.kind === "question" && !post.courseSlug &&
      (post.sectionNumber || post.sectionTitle || post.lessonId || post.lessonTitle)) {
    throw new HttpError(400, "A course must be selected for section or lesson questions.", "COURSE_REQUIRED");
  }
  if (post.kind === "question" && post.courseSlug) {
    const courseResult = await pool.query(
      "SELECT title, data FROM content_items WHERE content_type = 'course' AND slug = $1 AND published = true",
      [post.courseSlug],
    );
    if (!courseResult.rowCount) throw new HttpError(404, "Related course not found.", "COURSE_NOT_FOUND");
    course = courseResult.rows[0];
    if (post.sectionNumber) {
      const section = course.data.curriculum?.[post.sectionNumber - 1];
      if (!section || (post.sectionTitle && section.title !== post.sectionTitle)) {
        throw new HttpError(400, "The selected course section is invalid.", "INVALID_COURSE_SECTION");
      }
      if (post.lessonId && !section.items?.some((item) => item.id === post.lessonId)) {
        throw new HttpError(400, "The selected course lesson is invalid.", "INVALID_COURSE_LESSON");
      }
    } else if (post.lessonId) {
      throw new HttpError(400, "Select a course section for the lesson.", "INVALID_COURSE_LESSON");
    }
  }
  const result = await pool.query(
    `INSERT INTO community_posts(
       author_id, kind, title, course, channel_slug, body,
       course_slug, section_number, section_title, lesson_id, lesson_title
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [
      req.user.id,
      post.kind,
      post.kind === "question" ? post.title : null,
      post.kind === "question" ? (course?.title || post.course) : null,
      post.kind === "message" ? post.channel : null,
      post.body,
      post.kind === "question" ? post.courseSlug || null : null,
      post.kind === "question" ? post.sectionNumber || null : null,
      post.kind === "question" ? post.sectionTitle || null : null,
      post.kind === "question" ? post.lessonId || null : null,
      post.kind === "question" ? post.lessonTitle || null : null,
    ],
  );
  const created = await pool.query(
    `${communityPostSelect}
     WHERE p.id = $2`,
    [req.user.id, result.rows[0].id],
  );
  res.status(201).json({ item: created.rows[0] });
}));

app.post("/api/community/posts/:id/reactions", authenticate, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "post id");
  const { reaction, active } = parseBody(communityReactionSchema, req.body);
  const post = await pool.query("SELECT kind FROM community_posts WHERE id = $1", [id]);
  if (!post.rowCount) throw new HttpError(404, "Community post not found.", "NOT_FOUND");
  if ((post.rows[0].kind === "question" && reaction !== "vote") ||
      (post.rows[0].kind !== "question" && reaction !== "like")) {
    throw new HttpError(400, "This reaction is not supported for the post.", "INVALID_REACTION");
  }
  if (active) {
    await pool.query(
      `INSERT INTO community_reactions(post_id, user_id, reaction)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [id, req.user.id, reaction],
    );
  } else {
    await pool.query(
      "DELETE FROM community_reactions WHERE post_id = $1 AND user_id = $2 AND reaction = $3",
      [id, req.user.id, reaction],
    );
  }
  res.status(204).end();
}));

app.post("/api/community/posts/:id/comments", authenticate, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "post id");
  const { body } = parseBody(communityCommentSchema, req.body);
  const post = await pool.query("SELECT 1 FROM community_posts WHERE id = $1", [id]);
  if (!post.rowCount) throw new HttpError(404, "Community post not found.", "NOT_FOUND");
  const result = await pool.query(
    `INSERT INTO community_comments(post_id, author_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, body, created_at`,
    [id, req.user.id, body],
  );
  const comment = await pool.query(
    `SELECT c.id, c.body AS text, c.created_at, u.full_name AS author, (u.role = 'admin') AS "isAdmin"
     FROM community_comments c JOIN users u ON u.id = c.author_id WHERE c.id = $1`,
    [result.rows[0].id],
  );
  res.status(201).json({ comment: comment.rows[0] });
}));

app.delete("/api/community/posts/:id", authenticate, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "post id");
  const result = await pool.query(
    `DELETE FROM community_posts WHERE id = $1 AND (author_id = $2 OR $3 = 'admin') RETURNING id`,
    [id, req.user.id, req.user.role],
  );
  if (!result.rowCount) {
    const exists = await pool.query("SELECT 1 FROM community_posts WHERE id = $1", [id]);
    if (!exists.rowCount) throw new HttpError(404, "Community post not found.", "NOT_FOUND");
    throw new HttpError(403, "You cannot delete another learner's post.", "FORBIDDEN");
  }
  res.status(204).end();
}));

app.post("/api/contact", contactLimit, asyncHandler(async (req, res) => {
  const message = parseBody(contactSchema, req.body);
  const result = await pool.query(
    `INSERT INTO contact_messages(name, email, subject, message)
     VALUES ($1, $2, $3, $4) RETURNING id, created_at`,
    [message.name, message.email, message.subject, message.message],
  );
  let notificationSent = false;
  let deliveryError = null;
  const formspreeEndpoint = config.FORMSPREE_ENDPOINT;
  const formspreeIsConfigured = formspreeEndpoint && !/your-form-id/i.test(formspreeEndpoint);
  if (formspreeIsConfigured) {
    try {
      const response = await fetch(formspreeEndpoint, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          name: message.name,
          email: message.email,
          _replyto: message.email,
          _subject: message.subject || "New SkillVexa contact message",
          message: message.message,
        }),
      });
      const responseBody = await response.text();
      let formspreeResult = null;
      try {
        formspreeResult = JSON.parse(responseBody);
      } catch {
        formspreeResult = null;
      }
      if (!response.ok || formspreeResult?.ok !== true) {
        throw new Error(`Formspree rejected the submission (HTTP ${response.status}).`);
      }
      notificationSent = true;
    } catch (error) {
      deliveryError = "FORM_DELIVERY_FAILED";
      console.error("Contact message was stored but Formspree delivery failed", { id: result.rows[0].id, error });
    }
  } else {
    const recipient = config.CONTACT_FORM_RECIPIENT || config.BREVO_CONTACT_EMAIL;
    if (recipient) {
      try {
        await sendEmail({
          to: recipient,
          subject: `Contact form: ${message.subject || "New message"}`,
          textContent: `From: ${message.name} <${message.email}>\n\n${message.message}`,
          htmlContent: `<p>From: ${escapeHtml(message.name)} &lt;${escapeHtml(message.email)}&gt;</p><p>${escapeHtml(message.message).replace(/\n/g, "<br>")}</p>`,
        });
        notificationSent = true;
      } catch (error) {
        deliveryError = "FORM_DELIVERY_FAILED";
        console.error("Contact message was stored but email notification failed", { id: result.rows[0].id, error });
      }
    }
    if (!recipient) deliveryError = "FORM_DELIVERY_NOT_CONFIGURED";
  }
  res.status(201).json({
    message: notificationSent
      ? "Your message was sent to our team."
      : "Your message was saved, but email delivery could not be confirmed. Please email us directly if you need a response.",
    id: result.rows[0].id,
    notificationSent,
    deliveryError,
  });
}));

app.post("/api/career-quiz/submissions", contactLimit, asyncHandler(async (req, res) => {
  const submission = parseBody(careerQuizSchema, req.body);
  const matchSlug = submission.match.href.split("/").pop();
  const result = await pool.query(
    `INSERT INTO career_quiz_submissions(name, email, answers, match_title, match_slug)
     VALUES ($1, $2, $3::jsonb, $4, $5) RETURNING id, created_at`,
    [submission.name, submission.email, JSON.stringify(submission.answers), submission.match.title, matchSlug],
  );
  res.status(201).json({ id: result.rows[0].id, match: submission.match, createdAt: result.rows[0].created_at });
}));

app.post("/api/uploads/profile", authenticate, express.raw({ type: "application/octet-stream", limit: "5mb" }), asyncHandler(async (req, res) => {
  if (config.cloudinaryConfigured) {
    throw new HttpError(400, "Use the signed Cloudinary uploader for profile images.", "CLOUDINARY_UPLOAD_REQUIRED");
  }
  const upload = readUpload(req, 5_000_000);
  if (!upload.mimeType.startsWith("image/")) {
    throw new HttpError(400, "Choose a JPG, PNG, or WebP profile image.", "INVALID_FILE");
  }
  const asset = await storeMedia({
    ownerId: req.user.id,
    buffer: upload.buffer,
    metadata: upload.metadata,
  });
  res.status(201).json({ asset });
}));

function getProfileUploadFolder(userId) {
  if (!config.cloudinaryConfigured) {
    throw new HttpError(503, "Cloudinary is not configured. Add its three backend environment variables.", "CLOUDINARY_NOT_CONFIGURED");
  }
  return `skillvexa/profiles/${userId}`;
}

app.get("/api/uploads/profile/upload-config", authenticate, asyncHandler(async (req, res) => {
  res.json({
    cloudName: config.CLOUDINARY_CLOUD_NAME,
    apiKey: config.CLOUDINARY_API_KEY,
    folder: getProfileUploadFolder(req.user.id),
  });
}));

app.post("/api/uploads/profile/signature", authenticate, asyncHandler(async (req, res) => {
  const folder = getProfileUploadFolder(req.user.id);
  const params = req.body?.paramsToSign;
  const timestamp = Number(params?.timestamp);
  if (
    params?.folder !== folder ||
    !String(params?.public_id || "").startsWith(`${folder}/`) ||
    !Number.isInteger(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 3600
  ) {
    throw new HttpError(400, "Cloudinary upload parameters are invalid or expired.", "INVALID_UPLOAD_PARAMETERS");
  }
  res.json({ signature: cloudinarySignature(params) });
}));

app.post("/api/uploads/profile/complete", authenticate, asyncHandler(async (req, res) => {
  const folder = getProfileUploadFolder(req.user.id);
  const cloudAsset = await getCloudinaryAsset(req.body?.publicId, "image");
  const metadata = cloudinaryMediaMetadata(cloudAsset, folder);
  const asset = await storeCloudinaryMedia({
    ownerId: req.user.id,
    courseType: null,
    courseSlug: null,
    metadata,
  });
  res.status(201).json({ asset });
}));

async function getCourseUploadContext(typeValue, slug) {
  if (!config.cloudinaryConfigured) {
    throw new HttpError(503, "Cloudinary is not configured. Add its three backend environment variables.", "CLOUDINARY_NOT_CONFIGURED");
  }
  const type = routeParam(typeValue, "content type");
  if (!["course", "public-course"].includes(type)) {
    throw new HttpError(400, "Media can only be attached to a course.", "INVALID_CONTENT_TYPE");
  }
  const result = await pool.query(
    "SELECT id, data FROM content_items WHERE content_type = $1 AND slug = $2",
    [type, slug],
  );
  if (!result.rowCount) throw new HttpError(404, "Save the course before uploading materials.", "COURSE_NOT_FOUND");
  return {
    type,
    course: result.rows[0],
    folder: `skillvexa/courses/${result.rows[0].id}`,
  };
}

app.get("/api/admin/content/:type/:slug/media/upload-config", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { folder } = await getCourseUploadContext(req.params.type, req.params.slug);
  res.json({
    cloudName: config.CLOUDINARY_CLOUD_NAME,
    apiKey: config.CLOUDINARY_API_KEY,
    folder,
  });
}));

app.post("/api/admin/content/:type/:slug/media/signature", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { folder } = await getCourseUploadContext(req.params.type, req.params.slug);
  const params = req.body?.paramsToSign;
  const timestamp = Number(params?.timestamp);
  if (
    params?.folder !== folder ||
    !Number.isInteger(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 3600
  ) {
    throw new HttpError(400, "Cloudinary upload parameters are invalid or expired.", "INVALID_UPLOAD_PARAMETERS");
  }
  res.json({ signature: cloudinarySignature(params) });
}));

app.post("/api/admin/content/:type/:slug/media/complete", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { type, folder } = await getCourseUploadContext(req.params.type, req.params.slug);
  const { publicId, resourceType, itemId, setCourseImage, disableDownload = false } = req.body || {};
  const cloudAsset = await getCloudinaryAsset(publicId, resourceType);
  const metadata = cloudinaryMediaMetadata(cloudAsset, folder);
  if (typeof disableDownload !== "boolean" || (disableDownload && metadata.resourceType !== "video")) {
    throw new HttpError(400, "Download controls can only be disabled for video uploads.", "INVALID_MEDIA_OPTIONS");
  }
  const result = await inTransaction(async (client) => {
    const lockedCourse = await client.query(
      "SELECT data FROM content_items WHERE content_type = $1 AND slug = $2 FOR UPDATE",
      [type, req.params.slug],
    );
    if (!lockedCourse.rowCount) throw new HttpError(404, "Course not found.", "NOT_FOUND");
    const data = lockedCourse.rows[0].data;
    const materials = Array.isArray(data.materials) ? data.materials : [];
    if (itemId && !data.curriculum?.some((section) =>
      section.items?.some((item) => item.id === itemId && ["lesson", "exercise"].includes(item.type))
    )) {
      throw new HttpError(400, "Choose a video lesson or exercise for the uploaded material.", "INVALID_LEARNING_ITEM");
    }
    if (setCourseImage && metadata.resourceType !== "image") {
      throw new HttpError(400, "Only an image can be used as the course card image.", "INVALID_MEDIA");
    }
    const asset = await storeCloudinaryMedia({
      queryable: client,
      ownerId: req.user.id,
      courseType: type,
      courseSlug: req.params.slug,
      metadata,
    });
    const material = {
      ...asset,
      ...(itemId ? { itemId } : {}),
      ...(metadata.resourceType === "video" ? { downloadDisabled: disableDownload } : {}),
    };
    const updatedMaterials = materials.some((entry) => entry.id === asset.id)
      ? materials.map((entry) => entry.id === asset.id ? material : entry)
      : [...materials, material];
    const updatedData = {
      ...data,
      materials: updatedMaterials,
      ...(setCourseImage ? { image: asset.url } : {}),
    };
    await client.query(
      `UPDATE content_items SET data = $1::jsonb, updated_at = now()
       WHERE content_type = $2 AND slug = $3`,
      [JSON.stringify(updatedData), type, req.params.slug],
    );
    return { asset: material, data: updatedData };
  });
  res.status(201).json(result);
}));

app.post("/api/admin/content/:type/:slug/media", authenticate, requireAdmin, express.raw({ type: "application/octet-stream", limit: "25mb" }), asyncHandler(async (req, res) => {
  if (config.cloudinaryConfigured) {
    throw new HttpError(400, "Use the signed Cloudinary uploader for course materials.", "CLOUDINARY_UPLOAD_REQUIRED");
  }
  const type = routeParam(req.params.type, "content type");
  const slug = req.params.slug;
  if (!["course", "public-course"].includes(type)) {
    throw new HttpError(400, "Media can only be attached to a course.", "INVALID_CONTENT_TYPE");
  }
  const upload = readUpload(req, 25_000_000);
  const result = await inTransaction(async (client) => {
    const course = await client.query(
      "SELECT data FROM content_items WHERE content_type = $1 AND slug = $2 FOR UPDATE",
      [type, slug],
    );
    if (!course.rowCount) throw new HttpError(404, "Course not found.", "NOT_FOUND");
    const asset = await storeMedia({
      queryable: client,
      ownerId: req.user.id,
      courseType: type,
      courseSlug: slug,
      buffer: upload.buffer,
      metadata: upload.metadata,
    });
    const data = course.rows[0].data;
    const materials = Array.isArray(data.materials) ? data.materials : [];
    if (!materials.some((material) => material.url === asset.url)) {
      materials.push(asset);
    }
    const updatedData = { ...data, materials };
    if (req.get("x-set-course-image") === "true" && asset.resourceType === "image") {
      updatedData.image = asset.url;
    }
    await client.query(
      `UPDATE content_items SET data = $1::jsonb, updated_at = now()
       WHERE content_type = $2 AND slug = $3`,
      [JSON.stringify(updatedData), type, slug],
    );
    return { asset, data: updatedData };
  });
  res.status(201).json(result);
}));

app.delete("/api/admin/content/:type/:slug/media/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "media asset id");
  const type = routeParam(req.params.type, "content type");
  const slug = req.params.slug;
  const updatedData = await inTransaction(async (client) => {
    const asset = await client.query(
      `SELECT secure_url, public_id, resource_type, storage_provider FROM media_assets
       WHERE id = $1 AND course_type = $2 AND course_slug = $3
       FOR UPDATE`,
      [id, type, slug],
    );
    if (!asset.rowCount) throw new HttpError(404, "Course media not found.", "MEDIA_NOT_FOUND");
    const course = await client.query(
      "SELECT data FROM content_items WHERE content_type = $1 AND slug = $2 FOR UPDATE",
      [type, slug],
    );
    if (!course.rowCount) throw new HttpError(404, "Course not found.", "NOT_FOUND");
    const url = asset.rows[0].secure_url;
    const data = course.rows[0].data;
    if (data.image === url || JSON.stringify(data).includes(url)) {
      const materials = Array.isArray(data.materials)
        ? data.materials.filter((material) => material.id !== id && material.url !== url)
        : [];
      const withoutMaterial = { ...data, materials };
      if (withoutMaterial.image === url || JSON.stringify(withoutMaterial).includes(url)) {
        throw new HttpError(409, "This file is still used by course content. Replace or remove those references first.", "MEDIA_IN_USE");
      }
      await client.query(
        `UPDATE content_items SET data = $1::jsonb, updated_at = now()
         WHERE content_type = $2 AND slug = $3`,
        [JSON.stringify(withoutMaterial), type, slug],
      );
      const references = await client.query(
        "SELECT 1 FROM content_items WHERE data::text LIKE '%' || $1 || '%' LIMIT 1",
        [url],
      );
      if (references.rowCount) {
        throw new HttpError(409, "This file is still referenced by another course.", "MEDIA_IN_USE");
      }
      if (asset.rows[0].storage_provider === "cloudinary") {
        await deleteCloudinaryAsset(asset.rows[0].public_id, asset.rows[0].resource_type);
      }
      await client.query("DELETE FROM media_assets WHERE id = $1", [id]);
      return withoutMaterial;
    }
    if (asset.rows[0].storage_provider === "cloudinary") {
      await deleteCloudinaryAsset(asset.rows[0].public_id, asset.rows[0].resource_type);
    }
    await client.query("DELETE FROM media_assets WHERE id = $1", [id]);
    return data;
  });
  res.json({ data: updatedData });
}));

app.get("/api/media/:id", optionalAuthenticate, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "media asset id");
  const result = await pool.query(
    `SELECT m.secure_url, m.provider_url, m.file_name, m.mime_type, m.byte_size, m.sha256, m.content, m.storage_provider,
       (
         m.owner_id = $2::uuid OR
         EXISTS (SELECT 1 FROM users u WHERE u.avatar_url = m.secure_url) OR
         EXISTS (
           SELECT 1 FROM content_items c
           WHERE c.published = true AND c.data::text LIKE '%' || m.secure_url || '%'
         ) OR $3
       ) AS can_read
     FROM media_assets m
     WHERE m.id = $1 AND (m.content IS NOT NULL OR m.storage_provider = 'cloudinary')`,
    [id, req.user?.id || null, req.user?.role === "admin"],
  );
  if (!result.rowCount || !result.rows[0].can_read) {
    throw new HttpError(404, "Media not found.", "MEDIA_NOT_FOUND");
  }

  const asset = result.rows[0];
  if (asset.storage_provider === "cloudinary") {
    res.setHeader("Cache-Control", "private, max-age=0, must-revalidate");
    return res.redirect(302, asset.provider_url);
  }
  const size = Number(asset.byte_size);
  const etag = `"${asset.sha256}"`;
  res.setHeader("ETag", etag);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, max-age=0, must-revalidate");
  if (req.get("if-none-match") === etag) return res.status(304).end();

  const filename = encodeURIComponent(asset.file_name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  res.setHeader("Content-Type", asset.mime_type);
  res.setHeader(
    "Content-Disposition",
    `${asset.mime_type.startsWith("image/") || asset.mime_type.startsWith("video/") ? "inline" : "attachment"}; filename*=UTF-8''${filename}`,
  );

  const range = req.get("range");
  if (!range) {
    res.setHeader("Content-Length", size);
    return res.send(asset.content);
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) {
    res.setHeader("Content-Range", `bytes */${size}`);
    return res.status(416).end();
  }
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[2] && match[1] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || end < start) {
    res.setHeader("Content-Range", `bytes */${size}`);
    return res.status(416).end();
  }
  res.status(206);
  res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  res.setHeader("Content-Length", end - start + 1);
  return res.send(asset.content.subarray(start, end + 1));
}));

app.get("/api/admin/content/:type", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  const result = await pool.query(
    `SELECT id, slug, title, data, published, access_level, created_at, updated_at
     FROM content_items WHERE content_type = $1 ORDER BY updated_at DESC LIMIT 500`,
    [type],
  );
  res.json({ items: result.rows });
}));

app.post("/api/admin/content/:type", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  const body = parseBody(contentSchema, req.body);
  if (["course", "public-course"].includes(type)) validateCourseAssessments(body.data);
  const result = await pool.query(
    `INSERT INTO content_items(content_type, slug, title, data, published, access_level)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     RETURNING id, slug, title, data, published, access_level, created_at, updated_at`,
    [type, body.slug, body.title, JSON.stringify(body.data), body.published, body.accessLevel || "free"],
  );
  res.status(201).json({ item: result.rows[0] });
}));

app.put("/api/admin/content/:type/:slug", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  const body = parseBody(contentSchema, { ...req.body, slug: req.params.slug });
  if (["course", "public-course"].includes(type)) validateCourseAssessments(body.data);
  const result = await pool.query(
    `UPDATE content_items SET title = $1, data = $2::jsonb, published = $3,
       access_level = COALESCE($4, access_level), updated_at = now()
    WHERE content_type = $5 AND slug = $6
     RETURNING id, slug, title, data, published, access_level, created_at, updated_at`,
    [body.title, JSON.stringify(body.data), body.published, body.accessLevel ?? null, type, body.slug],
  );
  if (!result.rowCount) throw new HttpError(404, "Content not found.", "NOT_FOUND");
  res.json({ item: result.rows[0] });
}));

app.delete("/api/admin/content/:type/:slug", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const type = routeParam(req.params.type, "content type");
  await inTransaction(async (client) => {
    const enrolled = await client.query(
      "SELECT 1 FROM enrollments WHERE content_type = $1 AND content_slug = $2 LIMIT 1",
      [type, req.params.slug],
    );
    if (enrolled.rowCount) throw new HttpError(409, "Content with active learner enrollments cannot be deleted.", "CONTENT_IN_USE");
    const assets = await client.query(
      `SELECT public_id, resource_type FROM media_assets
       WHERE course_type = $1 AND course_slug = $2 AND storage_provider = 'cloudinary'
       FOR UPDATE`,
      [type, req.params.slug],
    );
    for (const asset of assets.rows) {
      await deleteCloudinaryAsset(asset.public_id, asset.resource_type);
    }
    const result = await client.query("DELETE FROM content_items WHERE content_type = $1 AND slug = $2", [type, req.params.slug]);
    if (!result.rowCount) throw new HttpError(404, "Content not found.", "NOT_FOUND");
  });
  res.status(204).end();
}));

app.get("/api/admin/users", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 200);
  const result = await pool.query(
    `SELECT id, email, full_name AS name, role, avatar_url, email_verified_at, created_at
     FROM users ORDER BY created_at DESC LIMIT $1`,
    [limit],
  );
  res.json({ items: result.rows });
}));

app.get("/api/admin/users/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "user id");
  const result = await pool.query(
    `SELECT id, email, full_name AS name, role, avatar_url, email_verified_at, created_at
     FROM users WHERE id = $1`,
    [id],
  );
  if (!result.rowCount) throw new HttpError(404, "User not found.", "NOT_FOUND");
  res.json({ user: result.rows[0] });
}));

app.patch("/api/admin/users/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "user id");
  const body = parseBody(adminUserUpdateSchema, req.body);
  const user = await inTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('skillvexa_admin_membership'))");
    const current = await client.query("SELECT id, role FROM users WHERE id = $1 FOR UPDATE", [id]);
    if (!current.rowCount) throw new HttpError(404, "User not found.", "NOT_FOUND");
    if (current.rows[0].role === "admin" && body.role === "student") {
      const { rows } = await client.query("SELECT count(*)::int AS count FROM users WHERE role = 'admin'");
      if (rows[0].count <= 1) throw new HttpError(409, "At least one administrator account must remain.", "LAST_ADMIN");
    }
    const result = await client.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           token_version = token_version + CASE WHEN $2::text IS NOT NULL AND role <> $2::text THEN 1 ELSE 0 END,
           role = COALESCE($2::text, role),
           updated_at = now()
       WHERE id = $3
       RETURNING id, email, full_name AS name, role, avatar_url, email_verified_at, created_at`,
      [body.name ?? null, body.role ?? null, id],
    );
    return result.rows[0];
  });
  res.json({ user });
}));

app.delete("/api/admin/users/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "user id");
  if (id === req.user.id) throw new HttpError(409, "You cannot delete your own administrator account.", "SELF_DELETE");
  await inTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('skillvexa_admin_membership'))");
    const current = await client.query("SELECT role FROM users WHERE id = $1 FOR UPDATE", [id]);
    if (!current.rowCount) throw new HttpError(404, "User not found.", "NOT_FOUND");
    if (current.rows[0].role === "admin") {
      const { rows } = await client.query("SELECT count(*)::int AS count FROM users WHERE role = 'admin'");
      if (rows[0].count <= 1) throw new HttpError(409, "At least one administrator account must remain.", "LAST_ADMIN");
    }
    await client.query("DELETE FROM users WHERE id = $1", [id]);
  });
  res.status(204).end();
}));

app.get("/api/admin/contact-messages", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, name, email, subject, message, status, created_at
     FROM contact_messages ORDER BY created_at DESC LIMIT 200`,
  );
  res.json({ items: result.rows });
}));

app.patch("/api/admin/contact-messages/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "message id");
  const status = req.body?.status;
  if (!["new", "in_progress", "closed"].includes(status)) throw new HttpError(400, "Invalid message status.", "VALIDATION_ERROR");
  const result = await pool.query(
    `UPDATE contact_messages SET status = $1 WHERE id = $2
     RETURNING id, name, email, subject, message, status, created_at`,
    [status, id],
  );
  if (!result.rowCount) throw new HttpError(404, "Message not found.", "NOT_FOUND");
  res.json({ item: result.rows[0] });
}));

app.delete("/api/admin/contact-messages/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "message id");
  const result = await pool.query("DELETE FROM contact_messages WHERE id = $1", [id]);
  if (!result.rowCount) throw new HttpError(404, "Message not found.", "NOT_FOUND");
  res.status(204).end();
}));

app.get("/api/admin/career-quiz/submissions", authenticate, requireAdmin, asyncHandler(async (_req, res) => {
  const result = await pool.query(
    `SELECT id, name, email, answers, match_title, match_slug, created_at
     FROM career_quiz_submissions ORDER BY created_at DESC LIMIT 500`,
  );
  res.json({ items: result.rows });
}));

app.delete("/api/admin/career-quiz/submissions/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "submission id");
  const result = await pool.query("DELETE FROM career_quiz_submissions WHERE id = $1", [id]);
  if (!result.rowCount) throw new HttpError(404, "Submission not found.", "NOT_FOUND");
  res.status(204).end();
}));

app.get("/api/admin/community/posts", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 200);
  const result = await pool.query(
    `SELECT p.id, p.kind, p.title, p.course, p.channel_slug, p.body, p.created_at,
            u.full_name AS author, u.email AS author_email
     FROM community_posts p JOIN users u ON u.id = p.author_id
     ORDER BY p.created_at DESC LIMIT $1`,
    [limit],
  );
  res.json({ items: result.rows });
}));

app.get("/api/admin/qa-hub/notifications", authenticate, requireAdmin, asyncHandler(async (_req, res) => {
  const result = await pool.query(
    `SELECT p.id, p.title, p.course, p.created_at, u.full_name AS author
     FROM community_posts p JOIN users u ON u.id = p.author_id
     WHERE p.kind = 'question'
       AND NOT EXISTS (
         SELECT 1 FROM community_comments c JOIN users responder ON responder.id = c.author_id
         WHERE c.post_id = p.id AND responder.role = 'admin'
       )
     ORDER BY p.created_at DESC LIMIT 20`,
  );
  res.json({ items: result.rows });
}));

app.get("/api/admin/qa-hub/questions", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 200);
  const result = await pool.query(
    `SELECT p.id, p.title, p.course, p.course_slug AS "courseSlug",
            p.section_number AS "sectionNumber", p.section_title AS "sectionTitle",
            p.lesson_id AS "lessonId", p.lesson_title AS "lessonTitle",
            p.body, p.created_at, u.full_name AS author, u.email AS "authorEmail",
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'id', c.id, 'text', c.body, 'author', responder.full_name,
                'isAdmin', responder.role = 'admin', 'created_at', c.created_at
              ) ORDER BY c.created_at ASC)
              FROM community_comments c JOIN users responder ON responder.id = c.author_id
              WHERE c.post_id = p.id
            ), '[]'::jsonb) AS comments
     FROM community_posts p JOIN users u ON u.id = p.author_id
     WHERE p.kind = 'question'
     ORDER BY p.created_at DESC LIMIT $1`,
    [limit],
  );
  res.json({ items: result.rows });
}));

app.delete("/api/admin/community/posts/:id", authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const id = uuidParam(req.params.id, "post id");
  const result = await pool.query("DELETE FROM community_posts WHERE id = $1", [id]);
  if (!result.rowCount) throw new HttpError(404, "Community post not found.", "NOT_FOUND");
  res.status(204).end();
}));

app.use((_req, _res, next) => next(new HttpError(404, "API endpoint not found.", "NOT_FOUND")));
app.use(errorHandler);

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

if (config.NODE_ENV !== "test" && process.env.VERCEL !== "1") {
  const server = app.listen(config.PORT, () => {
    console.info(`SkillVexa API listening on port ${config.PORT}`);
  });

  async function shutdown(signal) {
    console.info(`${signal} received; closing API server`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  }

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

export { app };
export default app;
