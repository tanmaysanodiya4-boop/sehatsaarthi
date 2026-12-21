"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  isOnline: boolean;
  canInstall: boolean;
  isInstalled: boolean;
  swReady: boolean;
  installHintOpen: boolean;
  setInstallHintOpen: (open: boolean) => void;
  triggerInstall: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue>({
  isOnline: true,
  canInstall: false,
  isInstalled: false,
  swReady: false,
  installHintOpen: false,
  setInstallHintOpen: () => {},
  triggerInstall: async () => {},
});

/**
 * Registers the SehatSaarthi Service Worker, tracks online/offline status,
 * and captures the browser install prompt so any component can show
 * the "Install app" button and offline banner.
 */
export function PwaProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [installHintOpen, setInstallHintOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOnline(window.navigator.onLine);
    const standalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      Boolean(
        (window.navigator as unknown as { standalone?: boolean }).standalone
      );
    setIsInstalled(Boolean(standalone));

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallHintOpen(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "production") {
      // Dev chunk URLs are not content-hashed, so a cached service worker would serve stale code.
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
    } else if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => {
          setSwReady(true);
        })
        .catch(() => {
          // Non-blocking
        });
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
      } catch {
        setInstallHintOpen(true);
      }
      return;
    }
    setInstallHintOpen((prev) => !prev);
  };

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        canInstall: Boolean(deferredPrompt),
        isInstalled,
        swReady,
        installHintOpen,
        setInstallHintOpen,
        triggerInstall,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

/** Keep legacy export name so any existing imports continue working cleanly. */
export function PwaRegister() {
  return null;
}

export function usePwa(): PwaContextValue {
  return useContext(PwaContext);
}
