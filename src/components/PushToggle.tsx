import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { enablePush, disablePush, getPushPermission, pushSupported } from "@/lib/push-client";

export function PushToggle({ compact }: { compact?: boolean }) {
  const [state, setState] = useState<"unknown" | "off" | "on" | "denied" | "unsupported">("unknown");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!pushSupported()) return setState("unsupported");
      const perm = await getPushPermission();
      if (perm === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);

  if (state === "unsupported") return null;

  const onClick = async () => {
    setBusy(true);
    try {
      if (state === "on") {
        await disablePush();
        setState("off");
        toast("Notifications off");
      } else {
        const res = await enablePush();
        if (res.ok) {
          setState("on");
          toast.success("You're set ♥ You'll get a buzz when she adds something.");
        } else {
          toast.error(res.reason || "Couldn't enable");
          if (res.reason === "Permission denied") setState("denied");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const on = state === "on";
  const denied = state === "denied";

  if (compact) {
    return (
      <button
        onClick={onClick}
        disabled={busy || denied}
        className="p-2 rounded-full text-muted-foreground hover:text-foreground disabled:opacity-50"
        title={denied ? "Notifications blocked in browser settings" : on ? "Turn off notifications" : "Turn on notifications"}
      >
        {on ? <Bell className="h-4 w-4 text-primary" /> : <BellOff className="h-4 w-4" />}
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      disabled={busy || denied}
      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
        on ? "bg-primary/15 text-primary" : "bg-primary text-primary-foreground"
      } disabled:opacity-60`}
    >
      {on ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
      {denied ? "Notifications blocked" : on ? "Notifications on" : "Turn on notifications"}
    </button>
  );
}
