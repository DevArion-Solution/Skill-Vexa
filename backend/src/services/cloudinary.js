import { createHash } from "node:crypto";
import { config } from "../config.js";
import { HttpError } from "../errors.js";

const CLOUDINARY_API_BASE = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.CLOUDINARY_CLOUD_NAME)}`;
const UNSIGNABLE_PARAMS = new Set(["api_key", "callback", "cloud_name", "file", "resource_type", "signature"]);

function requireCloudinary() {
  if (!config.cloudinaryConfigured) {
    throw new HttpError(503, "Cloudinary is not configured. Add its three backend environment variables.", "CLOUDINARY_NOT_CONFIGURED");
  }
}

export function signCloudinaryParams(params, apiSecret) {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    throw new HttpError(400, "Upload signature parameters are invalid.", "INVALID_UPLOAD_PARAMETERS");
  }
  if (typeof apiSecret !== "string" || !apiSecret) {
    throw new HttpError(503, "Cloudinary is not configured.", "CLOUDINARY_NOT_CONFIGURED");
  }

  const entries = Object.entries(params).filter(([key]) => !UNSIGNABLE_PARAMS.has(key));
  if (entries.length === 0 || entries.some(([key, value]) =>
    !/^[a-z][a-z0-9_]*$/i.test(key) ||
    key.length > 64 ||
    !["string", "number", "boolean"].includes(typeof value) ||
    String(value).length > 1000
  )) {
    throw new HttpError(400, "Upload signature parameters are invalid.", "INVALID_UPLOAD_PARAMETERS");
  }

  const parameterString = entries
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return createHash("sha1")
    .update(`${parameterString}${apiSecret}`)
    .digest("hex");
}

export function cloudinaryMediaMetadata(asset, expectedFolder) {
  const formats = {
    jpg: ["image/jpeg", "image"],
    jpeg: ["image/jpeg", "image"],
    png: ["image/png", "image"],
    webp: ["image/webp", "image"],
    mp4: ["video/mp4", "video"],
    webm: ["video/webm", "video"],
    pdf: ["application/pdf", "raw"],
    zip: ["application/zip", "raw"],
    docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "raw"],
    xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "raw"],
    pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "raw"],
    txt: ["text/plain", "raw"],
  };
  const rawExtension = asset.resource_type === "raw" && typeof asset.public_id === "string"
    ? /\.([a-z0-9]{1,8})$/i.exec(asset.public_id)?.[1]?.toLowerCase()
    : undefined;
  const format = (typeof asset.format === "string" ? asset.format : rawExtension || "").toLowerCase();
  const [mimeType, expectedResourceType] = formats[format] || [];
  const assetFolder = asset.asset_folder || asset.folder;
  let secureUrl = null;
  try {
    if (typeof asset.secure_url === "string") secureUrl = new URL(asset.secure_url);
  } catch {
    throw new HttpError(400, "Cloudinary returned an invalid file URL.", "INVALID_MEDIA");
  }
  if (
    assetFolder !== expectedFolder ||
    !mimeType ||
    asset.resource_type !== expectedResourceType ||
    !Number.isSafeInteger(asset.bytes) ||
    asset.bytes < 1 ||
    typeof asset.public_id !== "string" ||
    !asset.public_id ||
    !secureUrl ||
    secureUrl.protocol !== "https:" ||
    secureUrl.hostname !== "res.cloudinary.com"
  ) {
    throw new HttpError(400, "Cloudinary returned an unsupported file or invalid upload details.", "INVALID_MEDIA");
  }
  const baseName = typeof asset.original_filename === "string" && asset.original_filename.trim()
    ? asset.original_filename.trim()
    : "upload";
  const fileName = /\.[a-z0-9]{1,8}$/i.test(baseName) ? baseName : `${baseName}.${format}`;
  return {
    publicId: asset.public_id,
    secureUrl: secureUrl.toString(),
    resourceType: expectedResourceType,
    fileName: fileName.replace(/[\\/\u0000-\u001f\u007f"]/g, "_").slice(0, 180) || `upload.${format}`,
    mimeType,
    byteSize: asset.bytes,
    createdAt: asset.created_at || new Date().toISOString(),
  };
}

export function cloudinarySignature(params) {
  requireCloudinary();
  return signCloudinaryParams(params, config.CLOUDINARY_API_SECRET);
}

function cloudinaryRequestHeaders() {
  requireCloudinary();
  const credentials = Buffer.from(`${config.CLOUDINARY_API_KEY}:${config.CLOUDINARY_API_SECRET}`).toString("base64");
  return { Authorization: `Basic ${credentials}` };
}

function cloudinaryError(status, message) {
  if (status === 404) return new HttpError(404, "The uploaded Cloudinary file could not be found.", "MEDIA_NOT_FOUND");
  if (status === 401 || status === 403) {
    return new HttpError(502, "Cloudinary rejected the backend credentials. Check the Cloudinary environment variables.", "CLOUDINARY_AUTH_FAILED");
  }
  return new HttpError(502, message, "CLOUDINARY_REQUEST_FAILED");
}

export async function getCloudinaryAsset(publicId, resourceType) {
  requireCloudinary();
  if (typeof publicId !== "string" || publicId.length < 1 || publicId.length > 255 ||
      !["image", "video", "raw"].includes(resourceType)) {
    throw new HttpError(400, "The uploaded Cloudinary file reference is invalid.", "INVALID_MEDIA");
  }

  const encodedPublicId = publicId.split("/").map(encodeURIComponent).join("/");
  const url = `${CLOUDINARY_API_BASE}/resources/${resourceType}/upload/${encodedPublicId}`;
  let response;
  try {
    response = await fetch(url, {
      headers: cloudinaryRequestHeaders(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error("Cloudinary asset lookup failed", error);
    throw new HttpError(502, "Cloudinary could not be reached. Please try again.", "CLOUDINARY_UNAVAILABLE");
  }
  if (!response.ok) throw cloudinaryError(response.status, "Cloudinary could not verify the uploaded file.");
  const asset = await response.json().catch(() => null);
  if (!asset || typeof asset !== "object") {
    throw new HttpError(502, "Cloudinary returned an unreadable file response.", "CLOUDINARY_INVALID_RESPONSE");
  }
  return asset;
}

export async function deleteCloudinaryAsset(publicId, resourceType) {
  requireCloudinary();
  if (typeof publicId !== "string" || !["image", "video", "raw"].includes(resourceType)) {
    throw new HttpError(400, "The Cloudinary file reference is invalid.", "INVALID_MEDIA");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = cloudinarySignature({ public_id: publicId, timestamp });
  const body = new URLSearchParams({
    api_key: config.CLOUDINARY_API_KEY,
    public_id: publicId,
    timestamp: String(timestamp),
    signature,
  });
  let response;
  try {
    response = await fetch(`${CLOUDINARY_API_BASE}/${resourceType}/destroy`, {
      method: "POST",
      headers: {
        ...cloudinaryRequestHeaders(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error("Cloudinary asset deletion failed", error);
    throw new HttpError(502, "Cloudinary could not be reached while deleting this file.", "CLOUDINARY_UNAVAILABLE");
  }
  if (!response.ok) throw cloudinaryError(response.status, "Cloudinary could not delete this file.");
  const result = await response.json().catch(() => null);
  if (!result || !["ok", "not_found"].includes(result.result)) {
    throw new HttpError(502, "Cloudinary did not confirm file deletion.", "CLOUDINARY_DELETE_FAILED");
  }
}
