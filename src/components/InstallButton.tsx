import { useEffect, useState } from "react";
import { Download, Share, Plus, X } from "lucide-react";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function detectIOS() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports as Mac
  const iPadOS = ua.includes("Mac") && "ontouchend" in document;
  return iOS || iPadOS;
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function InstallButton({ variant = "full" }: { variant?: "full" | "compact" }) {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showIos, setShowIos] = useState(false);
  const ios = detectIOS();

  useEffect(() => {
    if (isStandalone()) {
      setInstalled(true);
      return;
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) {
    return variant === "full" ? (
      <div className="rounded-2xl glass shadow-card p-5">
        <p className="text-sm font-medium">✓ Installed on this device</p>
        <p className="text-xs text-muted-foreground mt-1">
          Launch from your home screen any time.
        </p>
      </div>
    ) : null;
  }

  const onClick = async () => {
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
      return;
    }
    if (ios) setShowIos(true);
    else setShowIos(true); // also show fallback instructions for desktop without prompt
  };

  const canPromptNative = !!deferred;
  const Btn = (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-card hover:opacity-90"
    >
      <Download className="h-4 w-4" />
      Install app
    </button>
  );

  return (
    <>
      {variant === "full" ? (
        <div className="rounded-2xl glass shadow-card p-5">
          <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
            <Download className="h-3.5 w-3.5" /> Add to your phone
          </p>
          <h3 className="font-display text-lg font-semibold mt-1">Install Movie Corner</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {canPromptNative
              ? "One tap to install — opens like a real app."
              : ios
                ? "On iPhone, install from the Share menu in Safari."
                : "Use your browser's install option, or follow the steps below."}
          </p>
          <div className="mt-3">{Btn}</div>
        </div>
      ) : (
        Btn
      )}

      {showIos && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowIos(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-card shadow-card border border-border/50 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h3 className="font-display text-lg font-semibold">Install on your phone</h3>
              <button onClick={() => setShowIos(false)} className="text-muted-foreground p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            {ios ? (
              <ol className="mt-4 space-y-3 text-sm">
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">1.</span>
                  <span>
                    Open this page in <strong>Safari</strong> (not Chrome on iOS).
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">2.</span>
                  <span className="flex items-center gap-1">
                    Tap the <Share className="inline h-4 w-4 mx-1" /> Share button at the bottom.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">3.</span>
                  <span className="flex items-center gap-1">
                    Scroll and tap <Plus className="inline h-4 w-4 mx-1" />
                    <strong>"Add to Home Screen"</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">4.</span>
                  <span>Tap <strong>Add</strong> — the icon will appear on your home screen.</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm">
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">1.</span>
                  <span>
                    Open the browser menu (⋮ in Chrome / Edge, or the address bar in desktop).
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">2.</span>
                  <span>
                    Tap <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-semibold text-primary">3.</span>
                  <span>Confirm — launches like a native app.</span>
                </li>
              </ol>
            )}
            <button
              onClick={() => setShowIos(false)}
              className="mt-5 w-full rounded-full bg-primary text-primary-foreground py-2 text-sm font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
