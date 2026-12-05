"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Share2, Link2, Check, MessageCircle, Copy, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { nativeShareData, profileShareMessage, whatsappShareUrl } from "@/lib/share/profile-share";

/**
 * "Share Profile" for an APPROVED designer's public studio. Rendered only where the server has
 * already decided the studio is shareable (app/(app)/studio/[id]/page.tsx and the designer's own
 * /designer/studio page) — this component never decides eligibility; the studio page itself returns
 * 404 to the public for any studio that isn't approved.
 *
 * preferNative (public studio page): the device's own share sheet when the browser has one; a user
 * closing it is not an error. Otherwise, and always when preferNative is false (the designer's own
 * dashboard), a small popover: Copy link, WhatsApp, a copyable message for Instagram (Instagram has
 * no web API to post links, so nothing is published automatically) and the link itself.
 */
export function ShareProfileButton({
  url,
  studioName,
  preferNative = true,
  size = "lg",
  className,
}: {
  url: string;
  studioName: string;
  preferNative?: boolean;
  size?: "md" | "lg";
  className?: string;
}) {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [canNative, setCanNative] = useState(false);
  const [copied, setCopied] = useState<"link" | "message" | null>(null);
  // Copy results are also announced here — the shared toast isn't a live region.
  const [announcement, setAnnouncement] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const popoverId = useId();
  const message = profileShareMessage(studioName, url);

  // Feature-detect after mount (never during render, so server and client markup match).
  useEffect(() => {
    setCanNative(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  // Close on outside click / Escape (Escape hands focus back to the button).
  useEffect(() => {
    if (!open) return;
    firstItemRef.current?.focus();
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      // The trigger is the wrapper's first button (the shared Button doesn't forward refs).
      wrapRef.current?.querySelector<HTMLButtonElement>("button[aria-haspopup]")?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2200);
    return () => clearTimeout(t);
  }, [copied]);

  /** Opens the device share sheet. Resolves true when it was shown (shared or deliberately closed). */
  const shareNatively = async (): Promise<boolean> => {
    const data = nativeShareData(studioName, url);
    if (typeof navigator.share !== "function" || (navigator.canShare && !navigator.canShare(data))) return false;
    try {
      await navigator.share(data);
      return true;
    } catch (err) {
      // The user closed the share sheet — not an error, say nothing.
      if (err instanceof DOMException && err.name === "AbortError") return true;
      return false;
    }
  };

  const onTrigger = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    if (preferNative && (await shareNatively())) return;
    setOpen(true);
  };

  const copy = async (text: string, what: "link" | "message") => {
    if (await copyText(text)) {
      const done = what === "link" ? "Profile link copied!" : "Message copied — paste it into your Instagram bio, caption or DM.";
      setCopied(what);
      setAnnouncement(done);
      push(done, "success");
      return;
    }
    const failedMsg = "Couldn't copy automatically. The link is selected below — copy it from there.";
    setAnnouncement(failedMsg);
    push(failedMsg, "error");
    linkInputRef.current?.focus();
    linkInputRef.current?.select();
  };

  const item =
    "w-full flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-ink text-left transition-colors hover:bg-primary/5 focus-visible:bg-primary/5";

  return (
    <div ref={wrapRef} className={cn("relative w-full sm:w-auto", className)}>
      <Button
        type="button"
        variant="secondary"
        size={size}
        onClick={onTrigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        className="w-full sm:w-auto"
      >
        <Share2 size={16} aria-hidden="true" /> Share Profile
      </Button>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={`Share ${studioName}'s studio`}
          // Phones: as wide as the (full-width) button, so it can never run off screen; from sm up a
          // 288px menu aligned to the button's right edge.
          className="absolute inset-x-0 top-full z-30 mt-2 sm:left-auto sm:w-72 rounded-md border border-primary/10 bg-surface-lowest p-2 shadow-soft"
        >
          {canNative && (
            <button
              ref={firstItemRef}
              type="button"
              className={item}
              onClick={async () => {
                if (await shareNatively()) setOpen(false);
              }}
            >
              <Smartphone size={16} className="text-primary shrink-0" aria-hidden="true" /> Share via…
            </button>
          )}
          <button ref={canNative ? undefined : firstItemRef} type="button" className={item} onClick={() => copy(url, "link")}>
            {copied === "link" ? <Check size={16} className="text-emerald-600 shrink-0" aria-hidden="true" /> : <Link2 size={16} className="text-primary shrink-0" aria-hidden="true" />}
            {copied === "link" ? "Link copied" : "Copy link"}
          </button>
          <a href={whatsappShareUrl(message)} target="_blank" rel="noopener noreferrer" className={item} onClick={() => setOpen(false)}>
            <MessageCircle size={16} className="text-primary shrink-0" aria-hidden="true" /> Share on WhatsApp
          </a>
          <button type="button" className={item} onClick={() => copy(message, "message")}>
            {copied === "message" ? <Check size={16} className="text-emerald-600 shrink-0" aria-hidden="true" /> : <Copy size={16} className="text-primary shrink-0" aria-hidden="true" />}
            <span>
              {copied === "message" ? "Message copied" : "Copy message for Instagram"}
              <span className="block text-xs text-outline">For your bio, a caption or a DM</span>
            </span>
          </button>
          <div className="mt-1 border-t border-outline-variant px-3 pt-3 pb-1">
            <label htmlFor={`${popoverId}-link`} className="text-label-md text-outline">
              STUDIO LINK
            </label>
            <input
              id={`${popoverId}-link`}
              ref={linkInputRef}
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-1 w-full rounded-md border border-outline-variant bg-surface-low px-2.5 py-1.5 text-xs text-ink-variant"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** Clipboard API where available (secure contexts), else the legacy execCommand fallback. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  } catch {
    return false;
  }
}
