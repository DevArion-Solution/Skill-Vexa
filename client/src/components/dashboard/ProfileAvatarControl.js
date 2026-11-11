"use client";

import { useState } from "react";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import { ApiError, removeProfileImage, reportApiError, uploadProfileImage } from "@/lib/api";

export default function ProfileAvatarControl({ user, size = "large" }) {
  const [busy, setBusy] = useState(false);
  const large = size === "large";

  async function changeAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5_000_000) {
      reportApiError(new ApiError("Choose a JPG, PNG, or WebP image smaller than 5 MB.", 400, "INVALID_FILE"));
      return;
    }
    setBusy(true);
    try {
      const { user: updatedUser } = await uploadProfileImage(file);
      window.dispatchEvent(new CustomEvent("skillvexa:user-updated", { detail: updatedUser }));
    } catch (error) {
      reportApiError(error);
    } finally {
      setBusy(false);
    }
  }

  async function removeAvatar() {
    if (!user.avatarUrl || !window.confirm("Remove your profile picture?")) return;
    setBusy(true);
    try {
      const { user: updatedUser } = await removeProfileImage();
      window.dispatchEvent(new CustomEvent("skillvexa:user-updated", { detail: updatedUser }));
    } catch (error) {
      reportApiError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative shrink-0">
      <span
        className={`grid place-items-center rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#0F172A_100%)] bg-cover bg-center font-semibold text-white ${large ? "h-[110px] w-[110px] text-[36px] sm:h-[150px] sm:w-[150px] sm:text-[44px]" : "h-[88px] w-[88px] text-[30px]"}`}
        style={user.avatarUrl ? { backgroundImage: `url("${user.avatarUrl}")` } : undefined}
        aria-label={`${user.name}'s profile picture`}
      >
        {user.avatarUrl ? "" : user.initials}
      </span>
      <label aria-label="Change profile picture" className={`absolute bottom-1 right-1 grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-[#2563EB] text-white ${busy ? "cursor-wait opacity-60" : "cursor-pointer"}`}>
        <FiEdit2 className={`h-3.5 w-3.5 ${busy ? "animate-pulse" : ""}`} />
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={changeAvatar} className="sr-only" />
      </label>
      {user.avatarUrl ? (
        <button type="button" disabled={busy} onClick={removeAvatar} aria-label="Remove profile picture" className="absolute -right-2 top-1 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-white text-red-700 shadow disabled:opacity-50">
          <FiTrash2 className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
