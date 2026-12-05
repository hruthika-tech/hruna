"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Mail } from "lucide-react";
import { Field, Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

/** Seconds the resend button stays disabled after a reset email is requested (or refused as too soon). */
const RESEND_COOLDOWN_SECONDS = 30;
const GENERIC_ERROR = "Something went wrong. Please try again.";

type ResetResult = { ok: true } | { ok: false; message: string; rateLimited: boolean };

// Both the first request and every resend go through the same route (app/api/auth/forgot-password),
// i.e. Supabase's own resetPasswordForEmail() with the unchanged /reset-password redirect — Supabase
// has no separate "resend" call for recovery emails. The route answers identically for known and
// unknown addresses, and passes Supabase's own rate limit back as a 429; the cooldown below only
// stops needless clicks, it is not the protection.
async function requestReset(email: string): Promise<ResetResult> {
  try {
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true };
    return { ok: false, message: typeof data.message === "string" ? data.message : GENERIC_ERROR, rateLimited: res.status === 429 };
  } catch {
    return { ok: false, message: "We couldn't reach HRUNA just now. Check your connection and try again.", rateLimited: false };
  }
}

export function ForgotPasswordForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState(
    initialError === "expired"
      ? "That reset link has expired or was already used. Request a new one below."
      : initialError === "session-expired"
        ? "That reset link is no longer valid. Request a new one below."
        : ""
  );
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  // Resend state (success screen).
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  // Guards against a double click firing two requests before React re-renders the disabled button.
  const inFlight = useRef(false);

  const secondsLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  // Tick once a second while a cooldown runs. Measured against a deadline, so a throttled background
  // tab still ends the cooldown on time.
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= cooldownUntil) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownUntil]);

  const startCooldown = () => {
    const n = Date.now();
    setNow(n);
    setCooldownUntil(n + RESEND_COOLDOWN_SECONDS * 1000);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError("Enter your email address to continue.");
      return;
    }
    setError("");
    setLoading(true);
    const result = await requestReset(email);
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSent(true);
    setResendNotice(null);
    // The first email is already on its way; offer a resend once it has had a moment to arrive.
    startCooldown();
  };

  const onResend = async () => {
    if (inFlight.current || secondsLeft > 0) return;
    inFlight.current = true;
    setResending(true);
    setResendNotice(null);
    const result = await requestReset(email);
    inFlight.current = false;
    setResending(false);
    if (result.ok) {
      setResendNotice({
        kind: "success",
        text: `If an account exists for that email, a new reset link is on its way. You can resend again in ${RESEND_COOLDOWN_SECONDS} seconds.`,
      });
      startCooldown();
    } else {
      setResendNotice({ kind: "error", text: result.message });
      // Supabase refused because it was too soon: wait before offering the button again.
      if (result.rateLimited) startCooldown();
    }
  };

  const useDifferentEmail = () => {
    setSent(false);
    setResendNotice(null);
    setCooldownUntil(0);
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center text-center gap-4 py-4" data-testid="forgot-password-sent">
        <div className="w-14 h-14 rounded-full bg-primary-container flex items-center justify-center text-primary" aria-hidden="true">
          <Mail size={24} />
        </div>
        <p className="text-label-md text-outline">RESET PASSWORD</p>
        <h1 className="text-headline-sm">Check your email</h1>
        <p className="text-sm text-ink-variant max-w-xs">
          If an account exists for <span className="text-ink font-medium break-all">{email}</span>, we&apos;ve sent a
          password reset link. It can take a minute to arrive &mdash; check your spam folder too.
        </p>

        <Button
          type="button"
          onClick={onResend}
          disabled={resending || secondsLeft > 0}
          // While waiting, a soft burgundy tint with full-strength text instead of the default 40%
          // fade, so the countdown stays readable (burgundy on blush, well above 4.5:1).
          className="w-full max-w-xs mt-2 disabled:opacity-100 disabled:bg-primary/10 disabled:text-primary"
          aria-describedby="resend-status"
          data-testid="resend-reset-link"
        >
          {resending ? (
            <>
              <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Sending…
            </>
          ) : secondsLeft > 0 ? (
            `Resend available in ${secondsLeft} second${secondsLeft === 1 ? "" : "s"}`
          ) : (
            "Resend reset link"
          )}
        </Button>

        {/* One polite live region for progress + success, one alert for failures — the per-second
            countdown stays out of them so screen readers aren't interrupted every second. */}
        <p role="status" aria-live="polite" className="text-xs text-ink-variant max-w-xs min-h-[1rem]" data-testid="resend-status">
          {resending ? "Sending a new reset link…" : resendNotice?.kind === "success" ? resendNotice.text : ""}
        </p>
        {resendNotice?.kind === "error" && (
          <p role="alert" className="text-xs text-error max-w-xs -mt-2" data-testid="resend-error">
            {resendNotice.text}
          </p>
        )}

        <div className="flex flex-col items-center gap-3 mt-2 text-sm">
          <button type="button" onClick={useDifferentEmail} className="text-ink-variant hover:text-ink hover:underline">
            Use a different email
          </button>
          <Link href="/login" className="text-primary font-medium hover:underline">
            ← Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <p className="text-label-md text-outline mb-2">RESET PASSWORD</p>
      <h1 className="text-headline-md mb-3">Forgot your password?</h1>
      <p className="text-sm text-ink-variant mb-8">
        Enter your email address and we&apos;ll send you a link to reset your password.
      </p>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <Field label="Email address" htmlFor="email" required error={error}>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </Field>
        <Button type="submit" className="w-full mt-2" disabled={loading}>
          {loading ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <p className="text-sm text-ink-variant mt-8 text-center">
        <Link href="/login" className="text-primary font-medium hover:underline">
          ← Back to sign in
        </Link>
      </p>
    </>
  );
}
