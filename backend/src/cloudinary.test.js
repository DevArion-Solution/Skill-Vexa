import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { cloudinaryMediaMetadata, signCloudinaryParams } from "./services/cloudinary.js";

test("Cloudinary signs upload parameters in sorted order", () => {
  const expected = createHash("sha1")
    .update("folder=skillvexa/courses/course-1&timestamp=123secret")
    .digest("hex");
  assert.equal(
    signCloudinaryParams({ timestamp: 123, folder: "skillvexa/courses/course-1" }, "secret"),
    expected,
  );
});

test("Cloudinary excludes parameters that must never be signed", () => {
  const expected = createHash("sha1").update("timestamp=123secret").digest("hex");
  assert.throws(
    () => signCloudinaryParams({ api_key: { secret: true }, timestamp: { invalid: true } }, "secret"),
    { code: "INVALID_UPLOAD_PARAMETERS" },
  );
  assert.equal(signCloudinaryParams({ api_key: "public-key", timestamp: 123 }, "secret"), expected);
  assert.throws(
    () => signCloudinaryParams({ timestamp: { invalid: true } }, "secret"),
    { code: "INVALID_UPLOAD_PARAMETERS" },
  );
});

test("Cloudinary recognizes raw media formats from the public ID extension", () => {
  for (const [extension, mimeType] of [
    ["pdf", "application/pdf"],
    ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ]) {
    const metadata = cloudinaryMediaMetadata({
      resource_type: "raw",
      public_id: `skillvexa/courses/course-1/asset.${extension}`,
      asset_folder: "skillvexa/courses/course-1",
      original_filename: "lesson",
      secure_url: `https://res.cloudinary.com/example/raw/upload/asset.${extension}`,
      bytes: 42,
    }, "skillvexa/courses/course-1");

    assert.equal(metadata.resourceType, "raw");
    assert.equal(metadata.mimeType, mimeType);
    assert.equal(metadata.fileName, `lesson.${extension}`);
  }
});

test("Cloudinary rejects raw assets with unsupported filename extensions", () => {
  assert.throws(() => cloudinaryMediaMetadata({
    resource_type: "raw",
    public_id: "skillvexa/courses/course-1/asset.exe",
    asset_folder: "skillvexa/courses/course-1",
    secure_url: "https://res.cloudinary.com/example/raw/upload/asset.exe",
    bytes: 42,
  }, "skillvexa/courses/course-1"), { code: "INVALID_MEDIA" });
});
