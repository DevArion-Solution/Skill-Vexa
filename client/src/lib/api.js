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
  const { asset } = await apiRequest("/api/uploads/profile", {
    method: "POST",
    body: file,
    headers: {
      "Content-Type": "application/octet-stream",
      "X-File-Name": encodeURIComponent(file.name),
      "X-File-Type": file.type,
    },
  });
  return apiRequest("/api/auth/avatar", {
    method: "POST",
    body: JSON.stringify({ assetId: asset.id }),
  });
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
