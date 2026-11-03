import { createHash, randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { inTransaction, pool } from "../db.js";
import { HttpError } from "../errors.js";
import { sendEmail } from "./mail.js";

const TOKEN_COOKIE = "skillvexa_session";
const DUMMY_PASSWORD_HASH = "$2b$12$Pf57P0zajGcTeD8Gq7DeQO2Dq7ChZxZzE3TVIJhVg4qs6BXvZZg0K";
const hash = (value) => createHash("sha256").update(value).digest("hex");

export function cookieOptions() {
  const [, amount, unit] = config.JWT_EXPIRES_IN.match(/^(\d+)([smhd])$/);
  const secondsPerUnit = { s: 1, m: 60, h: 3600, d: 86400 };
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: Number(amount) * secondsPerUnit[unit] * 1000,
  };
}

export function setSessionCookie(res, user) {
  const token = jwt.sign({ role: user.role, ver: user.sessionVersion ?? 0 }, config.JWT_SECRET, {
    subject: user.id,
    expiresIn: config.JWT_EXPIRES_IN,
    issuer: "skillvexa",
    audience: "skillvexa-web",
  });
  res.cookie(TOKEN_COOKIE, token, cookieOptions());
}

export function clearSessionCookie(res) {
  res.clearCookie(TOKEN_COOKIE, { ...cookieOptions(), maxAge: undefined });
}

export function verifySession(token) {
  return jwt.verify(token, config.JWT_SECRET, { issuer: "skillvexa", audience: "skillvexa-web" });
}

function publicUser(row) {
  const user = {
    id: row.id,
    name: row.full_name,
    email: row.email,
    role: row.role,
    avatarUrl: row.avatar_url,
    emailVerified: Boolean(row.email_verified_at),
    createdAt: row.created_at,
  };
  if (Object.hasOwn(row, "token_version")) user.sessionVersion = row.token_version;
  return user;
}

export async function createUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  return inTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`skillvexa-signup:${email}`]);
    const existing = await client.query(
      `SELECT id, email, full_name, password_hash, role, avatar_url, email_verified_at, created_at
       FROM users WHERE lower(email) = $1 FOR UPDATE`,
      [email],
    );
    if (existing.rowCount) {
      const user = existing.rows[0];
      const passwordMatches = user.password_hash && await bcrypt.compare(password, user.password_hash);
      if (user.email_verified_at || !passwordMatches) {
        throw new HttpError(409, "An account with this email already exists. Log in or reset your password.", "ACCOUNT_EXISTS");
      }
      return user;
    }

    const result = await client.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, full_name, role, avatar_url, email_verified_at, created_at`,
      [name, email, passwordHash],
    );
    return result.rows[0];
  });
}

export async function signInWithGoogle({ subject, email, name }) {
  const user = await inTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`skillvexa-google:${subject}`]);
    const linked = await client.query(
      `SELECT id, email, full_name, role, avatar_url, email_verified_at, created_at, token_version
       FROM users WHERE google_sub = $1 FOR UPDATE`,
      [subject],
    );
    if (linked.rowCount) return linked.rows[0];

    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`skillvexa-email:${email}`]);
    const existing = await client.query(
      `SELECT id, email, full_name, role, avatar_url, email_verified_at, created_at, token_version, google_sub
       FROM users WHERE lower(email) = $1 FOR UPDATE`,
      [email],
    );
    if (existing.rowCount) {
      if (existing.rows[0].google_sub && existing.rows[0].google_sub !== subject) {
        throw new HttpError(409, "This email is already linked to another Google account.", "GOOGLE_ACCOUNT_LINKED");
      }
      const result = await client.query(
        `UPDATE users SET google_sub = $1, email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
         WHERE id = $2
         RETURNING id, email, full_name, role, avatar_url, email_verified_at, created_at, token_version`,
        [subject, existing.rows[0].id],
      );
      return result.rows[0];
    }

    const result = await client.query(
      `INSERT INTO users(full_name, email, password_hash, google_sub, email_verified_at)
       VALUES ($1, $2, NULL, $3, now())
       RETURNING id, email, full_name, role, avatar_url, email_verified_at, created_at, token_version`,
      [name, email, subject],
    );
    return result.rows[0];
  });
  return publicUser(user);
}

export async function createEmailVerification(user) {
  const token = randomBytes(32).toString("base64url");
  await pool.query(
    `UPDATE auth_tokens SET consumed_at = now()
     WHERE user_id = $1 AND purpose = 'verify_email' AND consumed_at IS NULL`,
    [user.id],
  );
  await pool.query(
    `INSERT INTO auth_tokens(user_id, purpose, token_hash, expires_at)
     VALUES ($1, 'verify_email', $2, now() + interval '24 hours')`,
    [user.id, hash(token)],
  );
  const link = `${config.FRONTEND_URL}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to: user.email,
    subject: "Verify your SkillVexa account",
    textContent: `Verify your email address: ${link}`,
    htmlContent: `<p>Welcome to SkillVexa.</p><p><a href="${link}">Verify your email address</a></p><p>This link expires in 24 hours.</p>`,
  });
}

export async function verifyEmail(token) {
  const verified = await inTransaction(async (client) => {
    const result = await client.query(
      `SELECT t.user_id, t.consumed_at, t.expires_at, u.email_verified_at
       FROM auth_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = $1 AND t.purpose = 'verify_email'
       FOR UPDATE OF t`,
      [hash(token)],
    );
    const record = result.rows[0];
    if (!record) return false;
    if (record.consumed_at) return Boolean(record.email_verified_at);
    if (new Date(record.expires_at) <= new Date()) return false;
    await client.query("UPDATE auth_tokens SET consumed_at = now() WHERE token_hash = $1", [hash(token)]);
    await client.query("UPDATE users SET email_verified_at = now(), updated_at = now() WHERE id = $1", [record.user_id]);
    return true;
  });
  if (!verified) throw new HttpError(400, "This verification link is invalid or expired.", "INVALID_TOKEN");
}

export async function resendVerificationByEmail(email) {
  const result = await pool.query(
    "SELECT id, email, full_name, email_verified_at FROM users WHERE lower(email) = $1",
    [email],
  );
  if (!result.rowCount || result.rows[0].email_verified_at) return;
  const user = result.rows[0];
  await pool.query(
    `UPDATE auth_tokens SET consumed_at = now()
     WHERE user_id = $1 AND purpose = 'verify_email' AND consumed_at IS NULL`,
    [user.id],
  );
  await createEmailVerification(user);
}

export async function login({ email, password }) {
  const result = await pool.query(
    "SELECT id, email, full_name, password_hash, role, avatar_url, email_verified_at, created_at, token_version FROM users WHERE lower(email) = $1",
    [email],
  );
  const user = result.rows[0];
  const valid = await bcrypt.compare(password, user?.password_hash || DUMMY_PASSWORD_HASH);
  if (!user || !valid) throw new HttpError(401, "Email or password is incorrect.", "INVALID_CREDENTIALS");
  if (!user.email_verified_at && user.role !== "admin") {
    throw new HttpError(403, "Please verify your email before logging in.", "EMAIL_NOT_VERIFIED");
  }
  return publicUser(user);
}

export async function requestPasswordOtp(email) {
  const result = await pool.query("SELECT id, email FROM users WHERE lower(email) = $1", [email]);
  // Avoid account enumeration: a missing account has the same response and timing budget.
  if (!result.rowCount) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return;
  }
  const user = result.rows[0];
  const otp = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const otpHash = await bcrypt.hash(otp, 10);
  await pool.query(
    `UPDATE auth_tokens SET consumed_at = now()
     WHERE user_id = $1 AND purpose = 'password_reset' AND consumed_at IS NULL`,
    [user.id],
  );
  await pool.query(
    `INSERT INTO auth_tokens(user_id, purpose, token_hash, expires_at)
     VALUES ($1, 'password_reset', $2, now() + interval '10 minutes')`,
    [user.id, otpHash],
  );
  try {
    await sendEmail({
      to: user.email,
      subject: "Your SkillVexa password reset code",
      textContent: `Your password reset code is ${otp}. It expires in 10 minutes.`,
      htmlContent: `<p>Your SkillVexa password reset code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:8px">${otp}</p><p>It expires in 10 minutes.</p>`,
    });
  } catch (error) {
    console.error("Password reset email delivery failed", { error });
  }
}

export async function resetPassword({ email, otp, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const updated = await inTransaction(async (client) => {
    const result = await client.query(
      `SELECT t.id AS token_id, t.user_id, t.token_hash
       FROM auth_tokens t JOIN users u ON u.id = t.user_id
       WHERE lower(u.email) = $1 AND t.purpose = 'password_reset'
         AND t.consumed_at IS NULL AND t.expires_at > now() AND t.attempts < 5
       ORDER BY t.created_at DESC LIMIT 1 FOR UPDATE OF t`,
      [email],
    );
    const token = result.rows[0];
    const valid = token ? await bcrypt.compare(otp, token.token_hash) : false;
    if (!token || !valid) {
      if (token) await client.query("UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = $1", [token.token_id]);
      return false;
    }
    await client.query("UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = now() WHERE id = $2", [passwordHash, token.user_id]);
    await client.query("UPDATE auth_tokens SET consumed_at = now() WHERE user_id = $1 AND purpose = 'password_reset' AND consumed_at IS NULL", [token.user_id]);
    return true;
  });
  if (!updated) throw new HttpError(400, "The code is invalid or expired.", "INVALID_OTP");
}

export async function changePassword(userId, { currentPassword, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  return inTransaction(async (client) => {
    const result = await client.query(
      "SELECT id, email, full_name, password_hash, role, avatar_url, email_verified_at, created_at, token_version FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    const user = result.rows[0];
    if (!user || !user.password_hash || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      throw new HttpError(400, "Current password is incorrect.", "INVALID_CURRENT_PASSWORD");
    }
    if (await bcrypt.compare(password, user.password_hash)) {
      throw new HttpError(400, "Choose a password you have not used before.", "PASSWORD_UNCHANGED");
    }
    const updated = await client.query(
      `UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = now()
       WHERE id = $2
       RETURNING id, email, full_name, role, avatar_url, email_verified_at, created_at, token_version`,
      [passwordHash, userId],
    );
    return publicUser(updated.rows[0]);
  });
}

export async function findUser(userId) {
  const result = await pool.query(
    "SELECT id, email, full_name, role, avatar_url, email_verified_at, created_at FROM users WHERE id = $1",
    [userId],
  );
  return result.rows[0] ? publicUser(result.rows[0]) : null;
}
