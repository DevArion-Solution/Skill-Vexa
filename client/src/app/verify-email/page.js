"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";

export default function VerifyEmailPage() {
  const [message, setMessage] = useState("Verifying your email address...");
  const [error, setError] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    apiRequest("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: token || "" }),
    })
      .then((result) => setMessage(result.message))
      .catch((requestError) => setError(requestError.message));
  }, []);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[linear-gradient(180deg,#D5E2FF_0%,#FFE6BD_100%)] px-4 py-12">
      <div className="w-full max-w-[560px] rounded-3xl bg-white p-8 text-center shadow-lg sm:p-12">
        <h1 className="font-display text-3xl font-semibold text-[#0F172A]">Email verification</h1>
        {error ? <p role="alert" className="mt-5 text-red-700">{error}</p> : <p role="status" className="mt-5 text-[#545C69]">{message}</p>}
        <Link href="/login" className="mt-8 inline-flex h-12 items-center rounded-full bg-[#2563EB] px-8 font-medium text-white">Continue to login</Link>
      </div>
    </main>
  );
}
