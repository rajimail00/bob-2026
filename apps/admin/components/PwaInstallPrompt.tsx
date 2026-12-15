"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "bob-pwa-install-dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallPrompt() {
  const [showIosTip, setShowIosTip] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    let isStandalone = false;
    let dismissed = false;
    try {
      isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as { standalone?: boolean }).standalone);
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // Ignore storage errors.
    }
    if (isStandalone || dismissed) return;

    const ua = navigator.userAgent;
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos) {
      setShowIosTip(true);
      return;
    }

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    }

    function onAppInstalled() {
      setInstallEvent(null);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  function dismiss() {
    setShowIosTip(false);
    setInstallEvent(null);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors.
    }
  }

  async function installApp() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    if (choice.outcome === "accepted") {
      setInstallEvent(null);
    }
  }

  if (!showIosTip && !installEvent) return null;

  return (
    <aside className="pwa-ios-tip" role="status" aria-label="Install BOB">
      <div className="pwa-ios-tip-text">
        <strong>Install BOB</strong>
        <span>
          {installEvent
            ? "Install the app for quick access and a full-screen experience."
            : <>Tap Share, then &ldquo;Add to Home Screen&rdquo;.</>}
        </span>
      </div>
      <div className="pwa-ios-tip-actions">
        {installEvent ? (
          <button type="button" className="pwa-install-btn" onClick={() => void installApp()}>
            Install
          </button>
        ) : null}
        <button type="button" className="pwa-ios-tip-close" aria-label="Dismiss install tip" onClick={dismiss}>
          ×
        </button>
      </div>
    </aside>
  );
}
