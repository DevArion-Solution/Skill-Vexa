"use client";

import Link from "next/link";
import { useState } from "react";
import { apiRequest } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [requested, setRequested] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest("/api/auth/password/otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setRequested(true);
      setMessage(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest("/api/auth/password/reset", {
        method: "POST",
        body: JSON.stringify({ email, otp, password }),
      });
      setMessage(result.message);
      setRequested(false);
      setOtp("");
      setPassword("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[linear-gradient(180deg,#D5E2FF_0%,#FFE6BD_100%)] px-4 py-12">
      <div className="w-full max-w-[560px] rounded-3xl bg-white p-6 shadow-lg sm:p-12">
        <h1 className="text-center font-display text-3xl font-semibold text-[#0F172A]">Reset your password</h1>
        <p className="mt-3 text-center leading-6 text-[#636363]">We&apos;ll email you a six-digit code to securely reset your password.</p>
        {!requested ? (
          <form onSubmit={requestCode} className="mt-8">
            <label className="block text-sm font-medium text-[#0F172A]">
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 h-12 w-full rounded-md border border-[#D5D9DF] bg-[#F8FAFC] px-4 outline-none focus:border-[#2563EB]"
              />
            </label>
            <button disabled={busy} className="mt-6 h-12 w-full rounded-full bg-[#2563EB] font-medium text-white disabled:opacity-60">
              {busy ? "Sending code..." : "Send reset code"}
            </button>
          </form>
        ) : (
          <form onSubmit={resetPassword} className="mt-8">
            <label className="block text-sm font-medium text-[#0F172A]">
              Six-digit code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                className="mt-2 h-12 w-full rounded-md border border-[#D5D9DF] bg-[#F8FAFC] px-4 tracking-[0.4em] outline-none focus:border-[#2563EB]"
              />
            </label>
            <label className="mt-5 block text-sm font-medium text-[#0F172A]">
              New password
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 h-12 w-full rounded-md border border-[#D5D9DF] bg-[#F8FAFC] px-4 outline-none focus:border-[#2563EB]"
              />
            </label>
            <button disabled={busy} className="mt-6 h-12 w-full rounded-full bg-[#2563EB] font-medium text-white disabled:opacity-60">
              {busy ? "Updating password..." : "Update password"}
            </button>
          </form>
        )}
        {error ? <p role="alert" className="mt-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
        {message ? <p role="status" className="mt-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-800">{message}</p> : null}
        <p className="mt-8 text-center text-sm text-[#545C69]"><Link href="/login" className="font-semibold text-[#2563EB]">Back to login</Link></p>
      </div>
    </main>
  );
}
