import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { config } from "../config.js";
import { HttpError } from "../errors.js";

export const GOOGLE_STATE_COOKIE = "skillvexa_google_state";
const STATE_TTL_SECONDS = 600;

function requireGoogleConfig() {
  if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
    throw new HttpError(503, "Google sign-in is not configured.", "GOOGLE_OAUTH_NOT_CONFIGURED");
  }
}

function oauthClient() {
  requireGoogleConfig();
  return new OAuth2Client(config.GOOGLE_CLIENT_ID, config.GOOGLE_CLIENT_SECRET, config.GOOGLE_REDIRECT_URI);
}

function signState(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", config.JWT_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function beginGoogleAuthorization(nextPath = "/admin") {
  const client = oauthClient();
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const next = typeof nextPath === "string" && nextPath.startsWith("/") && !nextPath.startsWith("//") && !nextPath.includes("\\")
    ? nextPath.slice(0, 500)
    : "/admin";
  const issuedAt = Math.floor(Date.now() / 1000);
  const stateCookie = signState({
    state,
    nonce,
    codeVerifier,
    next,
    issuedAt,
    expiresAt: issuedAt + STATE_TTL_SECONDS,
  });
  const url = client.generateAuthUrl({
    access_type: "online",
    prompt: "select_account",
    response_type: "code",
    scope: ["openid", "email", "profile"],
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return { url, stateCookie };
}

export function verifyGoogleAuthorizationState(cookieValue, returnedState) {
  if (typeof cookieValue !== "string" || cookieValue.length > 2000 || typeof returnedState !== "string") return null;
  const [encoded, suppliedSignature, extra] = cookieValue.split(".");
  if (!encoded || !suppliedSignature || extra !== undefined) return null;
  const expectedSignature = createHmac("sha256", config.JWT_SECRET).update(encoded).digest();
  let actualSignature;
  try {
    actualSignature = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return null;
  }
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.state !== "string" ||
    payload.state !== returnedState ||
    typeof payload.nonce !== "string" ||
    typeof payload.codeVerifier !== "string" ||
    typeof payload.next !== "string" ||
    !Number.isInteger(payload.expiresAt) ||
    !Number.isInteger(payload.issuedAt) ||
    payload.issuedAt > now + 30 ||
    payload.expiresAt <= now ||
    payload.expiresAt - payload.issuedAt > STATE_TTL_SECONDS
  ) return null;
  return payload;
}

export async function exchangeGoogleAuthorizationCode(code, statePayload) {
  const client = oauthClient();
  const { tokens } = await client.getToken({
    code,
    codeVerifier: statePayload.codeVerifier,
    redirect_uri: config.GOOGLE_REDIRECT_URI,
  });
  if (!tokens.id_token) throw new HttpError(401, "Google did not return a valid identity token.", "GOOGLE_AUTH_FAILED");
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.GOOGLE_CLIENT_ID });
  const claims = ticket.getPayload();
  if (
    !claims ||
    claims.nonce !== statePayload.nonce ||
    claims.email_verified !== true ||
    typeof claims.sub !== "string" ||
    typeof claims.email !== "string"
  ) {
    throw new HttpError(401, "Google account verification failed.", "GOOGLE_AUTH_FAILED");
  }
  return {
    subject: claims.sub,
    email: claims.email.trim().toLowerCase(),
    name: (typeof claims.name === "string" ? claims.name.trim() : "").slice(0, 100) || claims.email.split("@")[0].slice(0, 100),
  };
}
