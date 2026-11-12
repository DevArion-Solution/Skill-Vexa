"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import { ApiError, removeProfileImage, reportApiError, uploadProfileImage } from "@/lib/api";

export default function ProfileAvatarControl({ user, size = "large" }) {
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const controlRef = useRef(null);
  const inputRef = useRef(null);
  const menuId = useId();
  const large = size === "large";

  useEffect(() => {
    if (!menuOpen) return undefined;
    function handlePointerDown(event) {
      if (!controlRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  async function changeAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setMenuOpen(false);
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
    setMenuOpen(false);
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
    <div ref={controlRef} className="relative shrink-0">
      <span
        className={`grid place-items-center rounded-full bg-[linear-gradient(135deg,#2563EB_0%,#0F172A_100%)] bg-cover bg-center font-semibold text-white ${large ? "h-[110px] w-[110px] text-[36px] sm:h-[150px] sm:w-[150px] sm:text-[44px]" : "h-[88px] w-[88px] text-[30px]"}`}
        style={user.avatarUrl ? { backgroundImage: `url("${user.avatarUrl}")` } : undefined}
        aria-label={`${user.name}'s profile picture`}
      >
        {user.avatarUrl ? "" : user.initials}
      </span>
      <button
        type="button"
        aria-label="Profile picture options"
        aria-expanded={menuOpen}
        aria-controls={menuId}
        disabled={busy}
        onClick={() => setMenuOpen((open) => !open)}
        className="absolute bottom-1 right-1 grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-[#2563EB] text-white shadow-sm transition-colors hover:bg-[#1D4ED8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:cursor-wait disabled:opacity-60"
      >
        <FiEdit2 className={`h-3.5 w-3.5 ${busy ? "animate-pulse" : ""}`} />
      </button>
      {menuOpen ? (
        <div id={menuId} className="absolute right-0 top-full z-20 mt-2 w-44 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-1.5 text-[#0F172A] shadow-[0_8px_24px_rgba(15,23,42,0.16)]">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              inputRef.current?.click();
              setMenuOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition-colors hover:bg-[#F3F5F8] disabled:opacity-50"
          >
            <FiEdit2 className="h-4 w-4 text-[#545C69]" />
            {user.avatarUrl ? "Change photo" : "Upload photo"}
          </button>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={changeAvatar} className="sr-only" />
          {user.avatarUrl ? (
            <button type="button" disabled={busy} onClick={removeAvatar} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50">
              <FiTrash2 className="h-4 w-4" />
              Remove photo
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
