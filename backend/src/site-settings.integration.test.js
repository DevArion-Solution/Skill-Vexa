import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

process.env.NODE_ENV = "test";

const [{ app }, { createUser }, { pool }] = await Promise.all([
  import("./server.js"),
  import("./services/auth.js"),
  import("./db.js"),
]);

test("admin updates and removes database-backed public contact details", async () => {
  const suffix = randomUUID();
  const emailMarker = `site-settings-${suffix}@example.invalid`;
  const phoneMarker = `+1-555-${suffix.slice(0, 8)}`;
  const originalResult = await pool.query(
    `SELECT title, data, published, access_level, updated_at
     FROM content_items WHERE content_type = 'config' AND slug = 'siteConfig'`,
  );
  assert.equal(originalResult.rowCount, 1);
  const original = originalResult.rows[0];
  const user = await createUser({
    name: "Site Settings Test Admin",
    email: `site-settings-admin-${suffix}@example.invalid`,
    password: "Site-settings-test-password-492!",
  });
  await pool.query(
    "UPDATE users SET role = 'admin', email_verified_at = now() WHERE id = $1",
    [user.id],
  );

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let settingsModified = false;

  async function request(path, { method = "GET", cookie, body } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const payload = response.status === 204 ? null : await response.json();
    return { response, payload };
  }

  try {
    const login = await request("/api/auth/login", {
      method: "POST",
      body: { email: user.email, password: "Site-settings-test-password-492!" },
    });
    assert.equal(login.response.status, 200);
    const cookie = (login.response.headers.get("set-cookie") || "").split(";")[0];

    const initialData = original.data;
    const initialConfig = initialData.value;
    const initialEmails = Array.isArray(initialConfig.contactEmails)
      ? initialConfig.contactEmails
      : initialConfig.email ? [initialConfig.email] : [];
    const initialPhones = Array.isArray(initialConfig.contactPhones)
      ? initialConfig.contactPhones
      : initialConfig.phone ? [initialConfig.phone] : [];
    const updatedConfig = {
      ...initialConfig,
      email: emailMarker,
      contactEmails: [...initialEmails, emailMarker],
      phone: phoneMarker,
      contactPhones: [...initialPhones, phoneMarker],
    };

    const update = await request("/api/admin/content/config/siteConfig", {
      method: "PUT",
      cookie,
      body: {
        title: original.title,
        data: { ...initialData, value: updatedConfig },
        published: original.published,
        accessLevel: original.access_level,
      },
    });
    assert.equal(update.response.status, 200);
    settingsModified = true;
    assert.ok(update.payload.item.data.value.contactEmails.includes(emailMarker));
    assert.ok(update.payload.item.data.value.contactPhones.includes(phoneMarker));

    const publicConfig = await request("/api/content/config/siteConfig");
    assert.equal(publicConfig.response.status, 200);
    assert.ok(publicConfig.payload.item.value.contactEmails.includes(emailMarker));
    assert.ok(publicConfig.payload.item.value.contactPhones.includes(phoneMarker));

    const removedConfig = {
      ...updatedConfig,
      email: initialConfig.email,
      contactEmails: initialEmails,
      phone: initialConfig.phone,
      contactPhones: initialPhones,
    };
    const remove = await request("/api/admin/content/config/siteConfig", {
      method: "PUT",
      cookie,
      body: {
        title: original.title,
        data: { ...initialData, value: removedConfig },
        published: original.published,
        accessLevel: original.access_level,
      },
    });
    assert.equal(remove.response.status, 200);
    assert.ok(!remove.payload.item.data.value.contactEmails.includes(emailMarker));
    assert.ok(!remove.payload.item.data.value.contactPhones.includes(phoneMarker));
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections?.();
    });
    if (settingsModified) {
      await pool.query(
        `UPDATE content_items
         SET title = $1, data = $2::jsonb, published = $3, access_level = $4, updated_at = $5
         WHERE content_type = 'config' AND slug = 'siteConfig'`,
        [original.title, JSON.stringify(original.data), original.published, original.access_level, original.updated_at],
      );
    }
    await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
    await pool.end();
  }
});
