import { cloudinarySignature } from "./services/cloudinary.js";
import { config } from "./config.js";
import { pool } from "./db.js";

const folder = "skillvexa/migrated-media";
const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.CLOUDINARY_CLOUD_NAME)}`;
let migrated = 0;

try {
  if (!config.cloudinaryConfigured) {
    throw new Error("Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET before migrating media.");
  }

  while (true) {
    const result = await pool.query(
      `SELECT id, public_id, resource_type, file_name, mime_type, content
       FROM media_assets
       WHERE storage_provider = 'database' AND content IS NOT NULL
       ORDER BY id
       LIMIT 1`,
    );
    if (!result.rowCount) break;

    const asset = result.rows[0];
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = asset.id;
    const params = { folder, overwrite: true, public_id: publicId, timestamp };
    const form = new FormData();
    form.set("file", new Blob([asset.content], { type: asset.mime_type }), asset.file_name);
    form.set("api_key", config.CLOUDINARY_API_KEY);
    form.set("folder", folder);
    form.set("overwrite", "true");
    form.set("public_id", publicId);
    form.set("timestamp", String(timestamp));
    form.set("signature", cloudinarySignature(params));

    const response = await fetch(`${endpoint}/${asset.resource_type}/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(180_000),
    });
    const uploaded = await response.json().catch(() => null);
    if (
      !response.ok ||
      typeof uploaded?.public_id !== "string" ||
      typeof uploaded?.secure_url !== "string" ||
      uploaded.resource_type !== asset.resource_type
    ) {
      throw new Error(uploaded?.error?.message || `Cloudinary upload failed for media ${asset.id}.`);
    }

    const update = await pool.query(
      `UPDATE media_assets
       SET public_id = $1, provider_url = $2, storage_provider = 'cloudinary',
           resource_type = $3, content = NULL, sha256 = NULL
       WHERE id = $4 AND storage_provider = 'database' AND content IS NOT NULL
       RETURNING id`,
      [uploaded.public_id, uploaded.secure_url, uploaded.resource_type, asset.id],
    );
    if (!update.rowCount) {
      throw new Error(`Media ${asset.id} changed during migration; no database row was updated.`);
    }
    migrated += 1;
    console.info(`Migrated media ${asset.id} to Cloudinary.`);
  }

  console.info(`Cloudinary media migration complete. Migrated ${migrated} files.`);
} finally {
  await pool.end();
}
