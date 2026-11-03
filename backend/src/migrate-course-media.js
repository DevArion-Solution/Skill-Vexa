import { createHash, randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inTransaction, pool } from "./db.js";

const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(backendDirectory, "../..");
const publicDirectory = path.join(projectDirectory, "client", "public");
const mediaPrefixes = [
  "/images/dashboard/courses/",
  "/images/courses/",
  "/images/course-details/",
];
const mimeTypes = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
]);

function collectReferences(value, references) {
  if (typeof value === "string") {
    if (mediaPrefixes.some((prefix) => value.startsWith(prefix))) references.add(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectReferences(item, references));
    return;
  }
  if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectReferences(item, references));
  }
}

function rewriteReferences(value, assets) {
  if (typeof value === "string") return assets.get(value) || value;
  if (Array.isArray(value)) return value.map((item) => rewriteReferences(item, assets));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, rewriteReferences(item, assets)]),
  );
}

try {
  const summary = await inTransaction(async (client) => {
    const records = await client.query(
      `SELECT content_type, slug, data
       FROM content_items
       WHERE content_type IN ('course', 'public-course', 'config')
       FOR UPDATE`,
    );
    const references = new Set();
    records.rows.forEach((record) => collectReferences(record.data, references));
    const assets = new Map();
    let storedCount = 0;

    for (const reference of references) {
      const relativePath = path.posix.normalize(reference.slice(1));
      const filePath = path.resolve(publicDirectory, relativePath);
      if (!filePath.startsWith(`${publicDirectory}${path.sep}`)) {
        throw new Error(`Course media path is outside the public directory.`);
      }
      const mimeType = mimeTypes.get(path.extname(filePath).toLowerCase());
      if (!mimeType) throw new Error(`Unsupported course media format in the database.`);
      const [buffer, fileInfo] = await Promise.all([readFile(filePath), stat(filePath)]);
      if (fileInfo.size !== buffer.length) throw new Error("Course media changed while it was being read.");

      const publicId = `static-course-media:${relativePath}`;
      const id = randomUUID();
      const secureUrl = `/api/media/${id}`;
      const sha256 = createHash("sha256").update(buffer).digest("hex");
      const inserted = await client.query(
        `INSERT INTO media_assets(
           id, owner_id, public_id, secure_url, resource_type, file_name,
           mime_type, byte_size, sha256, content
         )
         VALUES ($1, NULL, $2, $3, 'image', $4, $5, $6, $7, $8)
         ON CONFLICT (public_id) DO UPDATE SET
           file_name = EXCLUDED.file_name,
           mime_type = EXCLUDED.mime_type,
           byte_size = EXCLUDED.byte_size,
           sha256 = EXCLUDED.sha256,
           content = EXCLUDED.content
         WHERE media_assets.sha256 IS DISTINCT FROM EXCLUDED.sha256
         RETURNING id, secure_url`,
        [id, publicId, secureUrl, path.basename(filePath), mimeType, buffer.length, sha256, buffer],
      );
      const asset = inserted.rowCount
        ? inserted.rows[0]
        : (await client.query(
          "SELECT id, secure_url FROM media_assets WHERE public_id = $1",
          [publicId],
        )).rows[0];
      if (!asset) throw new Error("Could not resolve a stored course media asset.");
      if (inserted.rowCount) storedCount += 1;
      assets.set(reference, asset.secure_url);
    }

    let updatedCount = 0;
    for (const record of records.rows) {
      const data = rewriteReferences(record.data, assets);
      if (JSON.stringify(data) === JSON.stringify(record.data)) continue;
      await client.query(
        `UPDATE content_items SET data = $1::jsonb, updated_at = now()
         WHERE content_type = $2 AND slug = $3`,
        [JSON.stringify(data), record.content_type, record.slug],
      );
      updatedCount += 1;
    }
    return { references: references.size, storedAssets: storedCount, updatedRecords: updatedCount };
  });
  console.info("Course media migration complete.", summary);
} finally {
  await pool.end();
}
