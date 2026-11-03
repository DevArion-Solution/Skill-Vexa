import test from "node:test";
import assert from "node:assert/strict";
import { inspectMediaUpload } from "./media.js";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

test("accepts a supported image with matching content and filename", () => {
  const result = inspectMediaUpload({
    buffer: png,
    mimeType: "image/png",
    fileName: "course.png",
    maxBytes: 1024,
  });
  assert.equal(result.fileName, "course.png");
  assert.equal(result.resourceType, "image");
  assert.equal(result.byteSize, png.length);
  assert.match(result.sha256, /^[0-9a-f]{64}$/);
});

test("rejects mismatched, unsupported, empty, and oversized uploads", () => {
  for (const upload of [
    { buffer: png, mimeType: "image/jpeg", fileName: "course.jpg", maxBytes: 1024 },
    { buffer: png, mimeType: "image/png", fileName: "course.exe", maxBytes: 1024 },
    { buffer: Buffer.alloc(0), mimeType: "image/png", fileName: "course.png", maxBytes: 1024 },
    { buffer: png, mimeType: "image/png", fileName: "course.png", maxBytes: 1 },
  ]) {
    assert.throws(() => inspectMediaUpload(upload), { code: "INVALID_FILE" });
  }
});

test("sanitizes path characters from uploaded filenames", () => {
  const result = inspectMediaUpload({
    buffer: png,
    mimeType: "image/png",
    fileName: "../course.png",
    maxBytes: 1024,
  });
  assert.equal(result.fileName, ".._course.png");
});
