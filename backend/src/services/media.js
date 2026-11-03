import { createHash } from "node:crypto";
import { extname } from "node:path";
import { HttpError } from "../errors.js";

const MIME_EXTENSIONS = new Map([
  ["image/jpeg", [".jpg", ".jpeg"]],
  ["image/png", [".png"]],
  ["image/webp", [".webp"]],
  ["video/mp4", [".mp4"]],
  ["video/webm", [".webm"]],
  ["application/pdf", [".pdf"]],
  ["application/zip", [".zip"]],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", [".docx"]],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", [".xlsx"]],
  ["application/vnd.openxmlformats-officedocument.presentationml.presentation", [".pptx"]],
  ["text/plain", [".txt"]],
]);

function hasSignature(buffer, mimeType) {
  if (mimeType === "image/jpeg") return buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (mimeType === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (mimeType === "video/mp4") return buffer.length >= 8 && buffer.toString("ascii", 4, 8) === "ftyp";
  if (mimeType === "video/webm") return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (mimeType === "application/pdf") return buffer.toString("ascii", 0, 5) === "%PDF-";
  if (mimeType === "application/zip" || mimeType.startsWith("application/vnd.openxmlformats-officedocument.")) {
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && [0x03, 0x05, 0x07].includes(buffer[2]);
  }
  if (mimeType === "text/plain") {
    if (buffer.includes(0)) return false;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function inspectMediaUpload({ buffer, mimeType, fileName, maxBytes }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > maxBytes) {
    throw new HttpError(400, "The selected file is empty or exceeds the upload size limit.", "INVALID_FILE");
  }
  const allowedExtensions = MIME_EXTENSIONS.get(mimeType);
  const extension = extname(fileName || "").toLowerCase();
  if (!allowedExtensions || !allowedExtensions.includes(extension) || !hasSignature(buffer, mimeType)) {
    throw new HttpError(400, "This file type is not supported or the file contents do not match its type.", "INVALID_FILE");
  }
  const safeName = (fileName || "upload")
    .replace(/[\\/\u0000-\u001f\u007f"]/g, "_")
    .trim()
    .slice(0, 180) || "upload";
  const resourceType = mimeType.startsWith("image/") ? "image" : mimeType.startsWith("video/") ? "video" : "raw";
  return {
    fileName: safeName,
    mimeType,
    byteSize: buffer.length,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    resourceType,
  };
}
