export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: "same-origin",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      cache: "no-store",
    });
  } catch (error) {
    throw new ApiError(error instanceof Error ? error.message : "The service could not be reached.", 0, "NETWORK_ERROR");
  }

  if (response.status === 204) return null;
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(
      response.ok ? "The service returned an unreadable response." : "The request could not be completed.",
      response.status,
      "INVALID_RESPONSE",
    );
  }
  if (!response.ok) {
    throw new ApiError(payload.error || "The request could not be completed.", response.status, payload.code || "REQUEST_FAILED");
  }
  return payload;
}

export async function uploadProfileImage(file) {
  if (file.size > 5_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new ApiError("Choose a JPG, PNG, or WebP image smaller than 5 MB.", 400, "INVALID_FILE");
  }
  const { cloudName, apiKey, folder } = await apiRequest("/api/uploads/profile/upload-config");
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = crypto.randomUUID();
  const paramsToSign = { folder, public_id: publicId, timestamp };
  const { signature } = await apiRequest("/api/uploads/profile/signature", {
    method: "POST",
    body: JSON.stringify({ paramsToSign }),
  });
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("folder", folder);
  formData.append("public_id", publicId);
  formData.append("timestamp", String(timestamp));
  formData.append("signature", signature);

  let response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: "POST",
      body: formData,
    });
  } catch (error) {
    throw new ApiError(error instanceof Error ? error.message : "Cloudinary could not be reached.", 0, "CLOUDINARY_UNAVAILABLE");
  }
  const cloudAsset = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(cloudAsset?.error?.message || "Cloudinary could not upload this profile image.", response.status, "CLOUDINARY_UPLOAD_FAILED");
  }
  const { asset } = await apiRequest("/api/uploads/profile/complete", {
    method: "POST",
    body: JSON.stringify({ publicId: cloudAsset.public_id }),
  });
  return apiRequest("/api/auth/avatar", {
    method: "POST",
    body: JSON.stringify({ assetId: asset.id }),
  });
}

export async function removeProfileImage() {
  return apiRequest("/api/auth/avatar", { method: "DELETE" });
}

export function reportApiError(error) {
  if (typeof window === "undefined") return;
  const message = error instanceof ApiError
    ? error.status === 0
      ? "Your changes are saved on this device, but could not be synchronized with SkillVexa."
      : `Your changes could not be synchronized: ${error.message}`
    : "Your changes could not be synchronized. Please try again.";
  window.dispatchEvent(new CustomEvent("skillvexa:api-error", { detail: { message } }));
}
