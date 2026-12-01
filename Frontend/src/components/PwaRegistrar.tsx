"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaRegistrar() {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  async function onInstallClick() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstallEvent(null);
    }
  }

  return (
    <>
      {!online ? (
        <div
          role="status"
          style={{
            position: "fixed",
            zIndex: 50,
            inset: "0 0 auto 0",
            padding: "0.45rem 1rem",
            background: "#805512",
            color: "#ffffff",
            fontSize: "0.8125rem",
            textAlign: "center",
          }}
        >
          Offline mode — showing cached routes and fares
        </div>
      ) : null}

      {installEvent && !dismissed ? (
        <div
          role="region"
          aria-label="Install KeCaS app"
          style={{
            position: "fixed",
            zIndex: 45,
            right: "1rem",
            bottom: "4.5rem",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            padding: "0.625rem 0.875rem",
            borderRadius: "999px",
            border: "1px solid #c9c1ad",
            background: "#173b2d",
            color: "#f8f3e8",
            boxShadow: "0 8px 20px rgb(16 43 33 / 24%)",
            fontSize: "0.8125rem",
          }}
        >
          <button
            type="button"
            onClick={onInstallClick}
            style={{
              border: 0,
              background: "transparent",
              color: "#f8f3e8",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Install KeCaS app
          </button>
          <button
            type="button"
            aria-label="Dismiss install prompt"
            onClick={() => setDismissed(true)}
            style={{
              border: 0,
              background: "transparent",
              color: "#efe6d2",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      ) : null}
    </>
  );
}
