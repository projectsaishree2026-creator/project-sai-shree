"use client";

import { useState } from "react";
import { CircleAlert, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AdminLogin() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // The editor's secret base URL is whatever this page was opened at, minus "/login".
    const base = window.location.pathname.replace(/\/login\/?$/, "");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-key": base.replace(/^\//, "") },
      body: JSON.stringify({ password }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error || "Login failed");
    window.location.href = base;
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper px-4 py-10">
      {/* Soft brand glow + faint grid */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-18rem] h-[36rem] w-[56rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--color-brand-100),transparent)] opacity-80" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)] opacity-60" />
      </div>

      <div className="relative w-full max-w-[380px]">
        <form onSubmit={submit} className="rounded-2xl border border-line bg-white p-6 shadow-[var(--shadow-soft)] sm:p-8" noValidate>
          <div className="flex flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={48} height={48} className="size-12 rounded-xl border border-line bg-white object-contain p-1 shadow-sm" />
            <h1 className="mt-4 text-lg font-semibold tracking-tight text-ink-900">Website editor</h1>
            <p className="mt-0.5 text-sm text-ink-500">Sai Shree Polyclinic</p>
          </div>

          <div className="mt-7">
            <label htmlFor="admin-password" className="mb-1.5 block text-[13px] font-medium text-ink-800">
              Password
            </label>
            <div className="relative">
              <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden />
              <input
                id="admin-password"
                type={show ? "text" : "password"}
                autoFocus
                autoComplete="current-password"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "admin-login-error" : undefined}
                className={cn(
                  "block h-11 w-full rounded-lg border border-line-strong bg-white pl-9 pr-11 text-base text-ink-900 outline-none transition-[border-color,box-shadow] placeholder:text-ink-400 hover:border-ink-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 sm:text-sm",
                  error && "border-red-400 focus:ring-red-500/15",
                )}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
                className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-ink-400 outline-none transition-colors hover:bg-surface hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </div>
            {error && (
              <p id="admin-login-error" role="alert" className="mt-2 flex items-start gap-1.5 text-sm font-medium text-red-600">
                <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
                {error}
              </p>
            )}
          </div>

          <button
            disabled={busy || !password}
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-semibold text-white shadow-sm outline-none transition-colors hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-brand-600/45 disabled:shadow-none"
          >
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-ink-500">Private editor for clinic staff. Don’t share this page’s address.</p>
      </div>
    </div>
  );
}
