import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/skillvexa_test";
process.env.JWT_SECRET = "google-oauth-test-secret-with-at-least-32-characters";
process.env.ADMIN_EMAIL = "admin@example.test";
process.env.ADMIN_PASSWORD = "test-admin-password-123";
process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/api/auth/google/callback";

const { beginGoogleAuthorization, verifyGoogleAuthorizationState } = await import("./googleOAuth.js");

test("Google OAuth uses signed state, nonce, PKCE, and an internal return path", () => {
  const { url, stateCookie } = beginGoogleAuthorization("/admin/settings?tab=billing");
  const authorizationUrl = new URL(url);
  const state = authorizationUrl.searchParams.get("state");
  const payload = verifyGoogleAuthorizationState(stateCookie, state);

  assert.equal(authorizationUrl.origin, "https://accounts.google.com");
  assert.equal(authorizationUrl.searchParams.get("code_challenge_method"), "S256");
  assert.equal(authorizationUrl.searchParams.get("nonce"), payload.nonce);
  assert.equal(payload.next, "/admin/settings?tab=billing");
  assert.equal(verifyGoogleAuthorizationState(stateCookie, `${state}-modified`), null);
});

test("Google OAuth rejects tampered state and normalizes unsafe return paths", () => {
  const { stateCookie } = beginGoogleAuthorization("//attacker.example");
  const [encoded, signature] = stateCookie.split(".");
  const replacement = signature[0] === "a" ? "b" : "a";
  const tampered = `${encoded}.${replacement}${signature.slice(1)}`;

  assert.equal(verifyGoogleAuthorizationState(tampered, "unknown"), null);
  assert.equal(verifyGoogleAuthorizationState(stateCookie, "unknown"), null);
  assert.equal(verifyGoogleAuthorizationState(stateCookie, JSON.parse(Buffer.from(encoded, "base64url").toString()).state).next, "/admin");
});
