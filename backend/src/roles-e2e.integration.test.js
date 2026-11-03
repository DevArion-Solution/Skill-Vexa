import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import test from "node:test";

process.env.NODE_ENV = "test";

const [{ app }, { pool }] = await Promise.all([
  import("./server.js"),
  import("./db.js"),
]);

test("anonymous, learner, and admin permissions and persistence", async () => {
  const suffix = randomUUID();
  const password = "Role-e2e-test-password-492!";
  const studentEmail = `e2e-student-${suffix}@example.invalid`;
  const peerEmail = `e2e-peer-${suffix}@example.invalid`;
  const adminEmail = `e2e-admin-${suffix}@example.invalid`;
  const freeSlug = `e2e-course-${suffix}`;
  const premiumSlug = `e2e-premium-${suffix}`;
  const stateKey = `e2e-state-${suffix}`;
  const communityPosts = [];
  let freeCourseCreated = false;
  let premiumCourseCreated = false;

  const passwordHash = await bcrypt.hash(password, 10);
  const fixtures = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, email_verified_at)
     VALUES
       ('E2E Student', $1, $4, 'student', now()),
       ('E2E Peer', $2, $4, 'student', now()),
       ('E2E Admin', $3, $4, 'admin', now())
     RETURNING id, email`,
    [studentEmail, peerEmail, adminEmail, passwordHash],
  );
  const student = fixtures.rows.find((user) => user.email === studentEmail);
  const peer = fixtures.rows.find((user) => user.email === peerEmail);
  const admin = fixtures.rows.find((user) => user.email === adminEmail);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { method = "GET", cookie, body, headers = {} } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const payload = response.status === 204 ? null : await response.json();
    return { response, payload };
  }

  async function login(email) {
    const { response, payload } = await request("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    assert.equal(response.status, 200);
    const cookie = (response.headers.get("set-cookie") || "").split(";")[0];
    assert.match(cookie, /^skillvexa_session=/);
    return cookie;
  }

  try {
    const studentCookie = await login(studentEmail);
    const peerCookie = await login(peerEmail);
    const adminCookie = await login(adminEmail);

    const health = await request("/api/health");
    assert.equal(health.response.status, 200);
    assert.equal(health.payload.database, "connected");

    for (const [path, options] of [
      ["/api/me/state", {}],
      ["/api/me/enrollments", {}],
      ["/api/community/posts?kind=question", {}],
      ["/api/admin/content/course", {}],
      ["/api/admin/users", {}],
      ["/api/admin/content/course", { method: "POST", body: { slug: "unauthorized", title: "No", data: {} } }],
    ]) {
      const { response } = await request(path, options);
      assert.equal(response.status, 401, `anonymous access should be denied: ${path}`);
    }

    const publicCourses = await request("/api/content/course");
    assert.equal(publicCourses.response.status, 200);
    assert.ok(Array.isArray(publicCourses.payload.items));
    assert.ok(publicCourses.payload.items.length >= 133);

    const createdFree = await request("/api/admin/content/course", {
      method: "POST",
      cookie: adminCookie,
      body: {
        slug: freeSlug,
        title: "Temporary E2E Course",
        data: { description: "Test-only course", curriculum: [{ number: 1, items: [{ id: "lesson-1", type: "lesson" }] }], materials: [] },
        published: true,
        accessLevel: "free",
      },
    });
    assert.equal(createdFree.response.status, 201);
    freeCourseCreated = true;
    const createdPremium = await request("/api/admin/content/course", {
      method: "POST",
      cookie: adminCookie,
      body: { slug: premiumSlug, title: "Temporary Premium Course", data: {}, published: true, accessLevel: "premium" },
    });
    assert.equal(createdPremium.response.status, 201);
    premiumCourseCreated = true;

    assert.equal((await request(`/api/content/course/${freeSlug}`)).response.status, 200);
    const anonymousPremium = await request(`/api/content/course/${premiumSlug}`);
    assert.equal(anonymousPremium.response.status, 403);
    assert.equal(anonymousPremium.payload.code, "PREMIUM_SUBSCRIPTION_REQUIRED");
    assert.equal((await request(`/api/content/course/${premiumSlug}`, { cookie: studentCookie })).response.status, 403);
    assert.equal((await request(`/api/content/course/${premiumSlug}`, { cookie: adminCookie })).response.status, 200);

    for (const path of ["/api/admin/content/course", "/api/admin/users"]) {
      assert.equal((await request(path, { cookie: studentCookie })).response.status, 403);
    }
    assert.equal((await request("/api/admin/content/course", {
      method: "POST",
      cookie: studentCookie,
      body: { slug: `nope-${suffix}`, title: "Forbidden", data: {}, published: true },
    })).response.status, 403);
    for (const method of ["PUT", "DELETE"]) {
      assert.equal((await request(`/api/admin/content/course/${freeSlug}`, {
        method,
        cookie: studentCookie,
        body: method === "PUT" ? { title: "Forbidden", data: {}, published: true } : undefined,
      })).response.status, 403);
    }

    const enrollment = await request("/api/me/enrollments", {
      method: "POST",
      cookie: studentCookie,
      body: { contentType: "course", contentSlug: freeSlug },
    });
    assert.equal(enrollment.response.status, 201);
    const duplicateEnrollment = await request("/api/me/enrollments", {
      method: "POST",
      cookie: studentCookie,
      body: { contentType: "course", contentSlug: freeSlug },
    });
    assert.equal(duplicateEnrollment.response.status, 201);
    assert.equal((await request("/api/me/enrollments", { cookie: studentCookie })).payload.items.filter((item) => item.content_slug === freeSlug).length, 1);
    const premiumEnrollment = await request("/api/me/enrollments", {
      method: "POST",
      cookie: studentCookie,
      body: { contentType: "course", contentSlug: premiumSlug },
    });
    assert.equal(premiumEnrollment.response.status, 403);

    const savedState = { completed: ["lesson-1"], notes: ["saved in Neon"] };
    assert.equal((await request(`/api/me/state/${stateKey}`, { method: "PUT", cookie: studentCookie, body: { value: savedState } })).response.status, 200);
    assert.deepEqual((await request(`/api/me/state/${stateKey}`, { cookie: studentCookie })).payload.value, savedState);
    assert.ok((await request("/api/me/state", { cookie: studentCookie })).payload.items.some((item) => item.key === stateKey));
    assert.equal((await request(`/api/me/state/${stateKey}`, { method: "DELETE", cookie: studentCookie })).response.status, 204);
    assert.equal((await request(`/api/me/state/${stateKey}`, { cookie: studentCookie })).response.status, 404);
    assert.equal((await request("/api/me/state/invalid%20key", { method: "PUT", cookie: studentCookie, body: { value: 1 } })).response.status, 400);

    assert.equal((await request("/api/auth/profile", { cookie: studentCookie })).response.status, 200);
    const profileUpdate = await request("/api/auth/profile", {
      method: "PATCH",
      cookie: studentCookie,
      body: { name: "Updated E2E Student" },
    });
    assert.equal(profileUpdate.response.status, 200);
    assert.equal(profileUpdate.payload.user.name, "Updated E2E Student");
    assert.equal((await request("/api/auth/me", { cookie: studentCookie })).payload.user.name, "Updated E2E Student");

    const question = await request("/api/community/posts", {
      method: "POST",
      cookie: studentCookie,
      body: { kind: "question", title: "E2E test question?", body: "This question is created for the role integration test." },
    });
    assert.equal(question.response.status, 201);
    communityPosts.push(question.payload.item.id);
    assert.ok((await request("/api/community/posts?kind=question", { cookie: studentCookie })).payload.items.some((item) => item.id === question.payload.item.id));
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}/reactions`, {
      method: "POST",
      cookie: studentCookie,
      body: { reaction: "vote", active: true },
    })).response.status, 204);
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}/comments`, {
      method: "POST",
      cookie: peerCookie,
      body: { body: "A test-only answer to confirm comments persist." },
    })).response.status, 201);
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}`, { method: "DELETE", cookie: peerCookie })).response.status, 403);
    assert.equal((await request(`/api/community/posts/${question.payload.item.id}`, { method: "DELETE", cookie: studentCookie })).response.status, 204);
    communityPosts.pop();

    const adminContent = await request("/api/admin/content/course", { cookie: adminCookie });
    assert.equal(adminContent.response.status, 200);
    assert.ok(adminContent.payload.items.some((item) => item.slug === freeSlug));
    const updateContent = await request(`/api/admin/content/course/${freeSlug}`, {
      method: "PUT",
      cookie: adminCookie,
      body: {
        title: "Updated Temporary E2E Course",
        data: { description: "Updated test-only course", curriculum: [], materials: [] },
        published: true,
        accessLevel: "free",
      },
    });
    assert.equal(updateContent.response.status, 200);
    assert.equal((await request(`/api/content/course/${freeSlug}`)).payload.item.title, "Updated Temporary E2E Course");
    assert.equal((await request(`/api/admin/content/course/${freeSlug}`, { method: "DELETE", cookie: adminCookie })).response.status, 409);

    const userList = await request("/api/admin/users?limit=200", { cookie: adminCookie });
    assert.equal(userList.response.status, 200);
    assert.ok(userList.payload.items.some((item) => item.id === student.id));
    assert.equal((await request(`/api/admin/users/${student.id}`, { cookie: adminCookie })).response.status, 200);
    const updatedUser = await request(`/api/admin/users/${student.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { name: "Admin Updated E2E Student" },
    });
    assert.equal(updatedUser.response.status, 200);
    assert.equal(updatedUser.payload.user.name, "Admin Updated E2E Student");
    const selfDelete = await request(`/api/admin/users/${admin.id}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(selfDelete.response.status, 409);
    assert.equal(selfDelete.payload.code, "SELF_DELETE");
    const deletePeer = await request(`/api/admin/users/${peer.id}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(deletePeer.response.status, 204);
    assert.equal((await request(`/api/admin/users/${peer.id}`, { cookie: adminCookie })).response.status, 404);

    const billing = await request("/api/billing/me", { cookie: studentCookie });
    assert.equal(billing.response.status, 200);

    const logout = await request("/api/auth/logout", { method: "POST", cookie: studentCookie });
    assert.equal(logout.response.status, 204);
    assert.match(logout.response.headers.get("set-cookie") || "", /skillvexa_session=.*(?:Max-Age=0|Expires=Thu, 01 Jan 1970)/i);
    assert.equal((await request("/api/auth/me")).response.status, 401);

    await pool.query("DELETE FROM enrollments WHERE content_type = 'course' AND content_slug = ANY($1::text[])", [[freeSlug, premiumSlug]]);
    const deleteFree = await request(`/api/admin/content/course/${freeSlug}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(deleteFree.response.status, 204);
    freeCourseCreated = false;
    const deletePremium = await request(`/api/admin/content/course/${premiumSlug}`, { method: "DELETE", cookie: adminCookie });
    assert.equal(deletePremium.response.status, 204);
    premiumCourseCreated = false;
    assert.equal((await request(`/api/content/course/${freeSlug}`)).response.status, 404);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections?.();
    });
    await pool.query("DELETE FROM community_posts WHERE id = ANY($1::uuid[])", [communityPosts]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[student.id, peer.id, admin.id]]);
    if (freeCourseCreated) {
      await pool.query("DELETE FROM enrollments WHERE content_type = 'course' AND content_slug = $1", [freeSlug]);
      await pool.query("DELETE FROM content_items WHERE content_type = 'course' AND slug = $1", [freeSlug]);
    }
    if (premiumCourseCreated) {
      await pool.query("DELETE FROM enrollments WHERE content_type = 'course' AND content_slug = $1", [premiumSlug]);
      await pool.query("DELETE FROM content_items WHERE content_type = 'course' AND slug = $1", [premiumSlug]);
    }
    await pool.end();
  }
});
