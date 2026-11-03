import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

process.env.NODE_ENV = "test";

const [{ app }, { config }, { pool }] = await Promise.all([
  import("./server.js"),
  import("./config.js"),
  import("./db.js"),
]);

test("signup recovers from Brevo failure and completes verification and login", async () => {
  config.BREVO_API_KEY = "test-api-key";
  config.BREVO_SENDER_EMAIL = "sender@example.invalid";

  const email = `auth-flow-${randomUUID()}@example.invalid`;
  const password = "Testing-password-492!";
  const originalFetch = globalThis.fetch;
  let deliveredEmail;
  let rejectEmail = true;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.url;
    if (url === "https://api.brevo.com/v3/smtp/email") {
      deliveredEmail = JSON.parse(init.body);
      if (rejectEmail) return new Response("Unauthorized", { status: 401 });
      return new Response("{}", { status: 201 });
    }
    return originalFetch(input, init);
  };

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function post(path, body) {
    return fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  try {
    const signup = await post("/api/auth/signup", { name: "Auth Flow Test", email, password });
    assert.equal(signup.status, 201);
    const failedDelivery = await signup.json();
    assert.equal(failedDelivery.verificationEmailSent, false);
    assert.match(failedDelivery.message, /account was created/i);

    const unverifiedLogin = await post("/api/auth/login", { email, password });
    assert.equal(unverifiedLogin.status, 403);
    assert.equal((await unverifiedLogin.json()).code, "EMAIL_NOT_VERIFIED");

    rejectEmail = false;
    const retrySignup = await post("/api/auth/signup", { name: "Auth Flow Test", email, password });
    assert.equal(retrySignup.status, 201);
    assert.equal((await retrySignup.json()).verificationEmailSent, true);
    assert.equal(deliveredEmail?.to[0]?.email, email);
    assert.match(deliveredEmail?.subject || "", /verify/i);
    const verificationUrl = deliveredEmail?.textContent.match(/https?:\/\/\S+/)?.[0];
    assert.ok(verificationUrl, "Brevo payload includes the verification link");
    const verificationToken = new URL(verificationUrl).searchParams.get("token");
    assert.ok(verificationToken);

    const verification = await post("/api/auth/verify-email", { token: verificationToken });
    assert.equal(verification.status, 200);

    const login = await post("/api/auth/login", { email, password });
    assert.equal(login.status, 200);
    const loginBody = await login.json();
    assert.equal(loginBody.user.email, email);
    assert.equal(loginBody.user.emailVerified, true);
    assert.match(login.headers.get("set-cookie") || "", /skillvexa_session=.*HttpOnly/i);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections?.();
    });
    await pool.query("DELETE FROM users WHERE lower(email) = $1", [email]);
    await pool.end();
  }
});
