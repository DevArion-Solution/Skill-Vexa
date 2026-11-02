"use client";

import { useEffect, useState } from "react";

export default function ApiErrorNotice() {
  const [message, setMessage] = useState("");

  useEffect(() => {
    function show(event) {
      setMessage(event.detail?.message || "A change could not be synchronized.");
    }
    window.addEventListener("skillvexa:api-error", show);
    return () => window.removeEventListener("skillvexa:api-error", show);
  }, []);

  if (!message) return null;
  return (
    <div role="alert" className="fixed bottom-4 right-4 z-[100] flex max-w-[min(90vw,440px)] items-start gap-4 rounded-lg border border-red-200 bg-white px-4 py-3 text-sm text-red-800 shadow-lg">
      <span>{message}</span>
      <button type="button" onClick={() => setMessage("")} aria-label="Dismiss notification" className="font-semibold">×</button>
    </div>
  );
}
