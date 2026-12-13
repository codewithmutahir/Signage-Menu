"use client";

import { useEffect, useRef } from "react";

// Cloudflare Turnstile. The widget writes its token into the parent form as `cf-turnstile-response`.
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (container: HTMLElement, options: { sitekey: string; theme?: "auto" | "light" | "dark" }) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Turnstile script failed to load."));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * `resetSignal` changes after every submit result. Turnstile tokens are single-use, so the widget
 * is reset then and the staff member solves a fresh check before retrying.
 */
export function TurnstileWidget({ siteKey, resetSignal }: { siteKey: string; resetSignal: unknown }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!siteKey || !container) return;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !window.turnstile || widgetIdRef.current) return;
        widgetIdRef.current = window.turnstile.render(container, { sitekey: siteKey, theme: "auto" });
      })
      .catch(() => {
        // The form still shows; the server rejects submits without a token, so the failure is visible there.
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (widgetIdRef.current && window.turnstile) window.turnstile.reset(widgetIdRef.current);
  }, [resetSignal]);

  if (!siteKey) return null;
  return <div ref={containerRef} className="turnstile" />;
}
