import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.FORMSPREE_ENDPOINT = "https://formspree.io/f/test-form-id";

const [{ app }, { pool }] = await Promise.all([
  import("./server.js"),
  import("./db.js"),
]);

test("contact form persists a message and forwards it to Formspree with POST", async () => {
  const originalFetch = globalThis.fetch;
  const forwarded = [];
  const messageIds = [];
  globalThis.fetch = async (input, options) => {
    const url = typeof input === "string" ? input : input.url;
    if (url === process.env.FORMSPREE_ENDPOINT) {
      forwarded.push({ url, options });
      return Response.json(forwarded.length === 1 ? { ok: true } : {
        ok: false,
        errors: [{ code: "test-rejected" }],
      }, { status: 200 });
    }
    return originalFetch(input, options);
  };

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const response = await originalFetch(`${baseUrl}/api/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Formspree Integration Test",
        email: "formspree-test@example.invalid",
        subject: "Temporary integration test",
        message: "Verify that a contact form submission is posted to Formspree.",
      }),
    });
    assert.equal(response.status, 201);
    const payload = await response.json();
    messageIds.push(payload.id);
    assert.equal(payload.notificationSent, true);
    assert.equal(payload.deliveryError, null);
    assert.equal(forwarded.length, 1);
    assert.equal(forwarded[0].url, process.env.FORMSPREE_ENDPOINT);
    assert.equal(forwarded[0].options.method, "POST");
    assert.equal(forwarded[0].options.headers.accept, "application/json");
    assert.deepEqual(JSON.parse(forwarded[0].options.body), {
      name: "Formspree Integration Test",
      email: "formspree-test@example.invalid",
      _replyto: "formspree-test@example.invalid",
      _subject: "Temporary integration test",
      message: "Verify that a contact form submission is posted to Formspree.",
    });

    const rejectedResponse = await originalFetch(`${baseUrl}/api/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Formspree Rejection Test",
        email: "formspree-rejection@example.invalid",
        subject: "Temporary rejection test",
        message: "Verify that the UI can distinguish a rejected Formspree notification.",
      }),
    });
    assert.equal(rejectedResponse.status, 201);
    const rejected = await rejectedResponse.json();
    messageIds.push(rejected.id);
    assert.equal(rejected.notificationSent, false);
    assert.equal(rejected.deliveryError, "FORM_DELIVERY_FAILED");
    assert.match(rejected.message, /saved, but email delivery could not be confirmed/);

    const stored = await pool.query(
      "SELECT count(*)::int AS count FROM contact_messages WHERE id = ANY($1::uuid[])",
      [messageIds],
    );
    assert.equal(stored.rows[0].count, 2);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections?.();
    });
    if (messageIds.length) await pool.query("DELETE FROM contact_messages WHERE id = ANY($1::uuid[])", [messageIds]);
    await pool.end();
  }
});
