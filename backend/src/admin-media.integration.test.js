import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.CLOUDINARY_CLOUD_NAME = "";
process.env.CLOUDINARY_API_KEY = "";
process.env.CLOUDINARY_API_SECRET = "";

const [{ app }, { createUser }, { pool }] = await Promise.all([
  import("./server.js"),
  import("./services/auth.js"),
  import("./db.js"),
]);

test("admin creates, edits, and deletes a course with database-backed media", async () => {
  const suffix = randomUUID();
  const email = `admin-media-${suffix}@example.invalid`;
  const slug = `integration-course-${suffix}`;
  const password = "Testing-password-492!";
  const content = Buffer.from("Neon-backed course material integration test.");
  const image = await readFile(new URL("../../client/public/images/courses/python.jpg", import.meta.url));
  const video = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0, 0x69, 0x73, 0x6f, 0x6d, 0x61, 0x76, 0x63, 0x31]);
  const user = await createUser({ name: "Media Admin Test", email, password });
  await pool.query(
    "UPDATE users SET role = 'admin', email_verified_at = now() WHERE id = $1",
    [user.id],
  );

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let createdCourse = false;

  try {
    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
    assert.match(cookie, /^skillvexa_session=/);

    const deniedCreate = await fetch(`${baseUrl}/api/admin/content/course`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug, title: "Unauthorized", data: {} }),
    });
    assert.equal(deniedCreate.status, 401);

    const create = await fetch(`${baseUrl}/api/admin/content/course`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        slug,
        title: "Integration Course",
        data: { description: "An integration-test course.", curriculum: [], materials: [] },
        published: true,
      }),
    });
    assert.equal(create.status, 201);
    createdCourse = true;

    const upload = await fetch(`${baseUrl}/api/admin/content/course/${slug}/media`, {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "x-file-name": "course-material.txt",
        "x-file-type": "text/plain",
        cookie,
      },
      body: content,
    });
    assert.equal(upload.status, 201);
    const { asset: materialAsset, data: materialData } = await upload.json();
    assert.equal(materialData.materials[0].url, materialAsset.url);
    assert.equal(materialData.materials[0].fileName, "course-material.txt");

    const imageUpload = await fetch(`${baseUrl}/api/admin/content/course/${slug}/media`, {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "x-file-name": "course-thumbnail.jpg",
        "x-file-type": "image/jpeg",
        "x-set-course-image": "true",
        cookie,
      },
      body: image,
    });
    assert.equal(imageUpload.status, 201);
    const { asset: imageAsset, data: imageData } = await imageUpload.json();
    assert.equal(imageData.image, imageAsset.url);

    const videoUpload = await fetch(`${baseUrl}/api/admin/content/course/${slug}/media`, {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "x-file-name": "course-preview.mp4",
        "x-file-type": "video/mp4",
        cookie,
      },
      body: video,
    });
    assert.equal(videoUpload.status, 201);
    const { asset: videoAsset } = await videoUpload.json();

    const materials = [materialAsset, imageAsset, videoAsset];
    const edit = await fetch(`${baseUrl}/api/admin/content/course/${slug}`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        title: "Edited Integration Course",
        data: {
          description: "Updated course description persisted in Neon.",
          content: "Updated course curriculum content.",
          curriculum: [{ number: 1, title: "Introduction", items: [{ id: "lesson-1", type: "lesson" }] }],
          materials,
          image: imageAsset.url,
          thumbnailUrl: imageAsset.url,
          videoUrl: videoAsset.url,
        },
        published: true,
        accessLevel: "free",
      }),
    });
    assert.equal(edit.status, 200);
    const editedItem = (await edit.json()).item;
    assert.equal(editedItem.title, "Edited Integration Course");
    assert.equal(editedItem.data.description, "Updated course description persisted in Neon.");
    assert.equal(editedItem.data.image, imageAsset.url);
    assert.equal(editedItem.data.thumbnailUrl, imageAsset.url);
    assert.equal(editedItem.data.videoUrl, videoAsset.url);

    const catalog = await fetch(`${baseUrl}/api/content/course`);
    assert.equal(catalog.status, 200);
    const catalogBody = await catalog.json();
    const publicCourse = catalogBody.items.find((item) => item.id === slug);
    assert.equal(publicCourse.title, "Edited Integration Course");
    assert.equal(publicCourse.description, "Updated course description persisted in Neon.");
    assert.equal(publicCourse.materials.length, 3);

    const detail = await fetch(`${baseUrl}/api/content/course/${slug}`);
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).item.videoUrl, videoAsset.url);

    for (const [asset, buffer, mimeType] of [
      [materialAsset, content, "text/plain"],
      [imageAsset, image, "image/jpeg"],
      [videoAsset, video, "video/mp4"],
    ]) {
      const range = await fetch(`${baseUrl}${asset.url}`, { headers: { range: "bytes=0-4" } });
      assert.equal(range.status, 206);
      assert.equal(range.headers.get("content-type").split(";")[0], mimeType);
      assert.equal(range.headers.get("content-range"), `bytes 0-4/${buffer.length}`);
      assert.deepEqual(Buffer.from(await range.arrayBuffer()), buffer.subarray(0, 5));
    }

    const clearReferences = await fetch(`${baseUrl}/api/admin/content/course/${slug}`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        title: editedItem.title,
        data: { ...editedItem.data, image: "", thumbnailUrl: "", videoUrl: "", materials: [] },
        published: true,
        accessLevel: "free",
      }),
    });
    assert.equal(clearReferences.status, 200);

    for (const asset of [materialAsset, imageAsset, videoAsset]) {
      const remove = await fetch(`${baseUrl}/api/admin/content/course/${slug}/media/${asset.id}`, {
        method: "DELETE",
        headers: { cookie },
      });
      assert.equal(remove.status, 200);
      assert.equal((await fetch(`${baseUrl}${asset.url}`)).status, 404);
    }

    const deleteCourse = await fetch(`${baseUrl}/api/admin/content/course/${slug}`, {
      method: "DELETE",
      headers: { cookie },
    });
    assert.equal(deleteCourse.status, 204);
    createdCourse = false;
    assert.equal((await fetch(`${baseUrl}/api/content/course/${slug}`)).status, 404);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeIdleConnections?.();
    });
    if (createdCourse) {
      await pool.query("DELETE FROM content_items WHERE content_type = 'course' AND slug = $1", [slug]);
    }
    await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
    await pool.end();
  }
});
