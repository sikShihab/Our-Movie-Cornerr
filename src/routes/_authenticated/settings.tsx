import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { Bell, BellRing, User as UserIcon, Camera, Loader2, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useNotifPrefs, useUpdatePrefs, type NotifPrefs } from "@/lib/notification-prefs";
import { PushToggle } from "@/components/PushToggle";
import { InstallButton } from "@/components/InstallButton";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [
    { title: "Profile and notifications — Our Movie Corner" },
    { name: "description", content: "Manage your profile, notification preferences, and phone installation for Our Movie Corner." },
    { property: "og:title", content: "Profile and notifications — Our Movie Corner" },
    { property: "og:description", content: "Manage your profile, notification preferences, and phone installation for Our Movie Corner." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

const ROWS: { kind: "add" | "watched" | "night"; label: string; help: string }[] = [
  { kind: "add", label: "Added to watchlist", help: "When a movie is added" },
  { kind: "watched", label: "Marked watched", help: "When something gets ticked off" },
  { kind: "night", label: "Movie night planned", help: "When a date is scheduled" },
];

function SettingsPage() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();

  const { data: profile } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [name, setName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const saveProfile = useMutation({
    mutationFn: async (patch: { display_name?: string; avatar_url?: string }) => {
      const { error } = await supabase.from("profiles").update(patch).eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile", user.id] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Saved ♥");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const onPickPhoto = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Pick an image");
      return;
    }
    try {
      const dataUrl = await compressImage(file, 256);
      saveProfile.mutate({ avatar_url: dataUrl });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't process image");
    }
  };

  const display = name || profile?.display_name || "";

  const { data: prefs, isLoading: prefsLoading } = useNotifPrefs(user.id);
  const updatePrefs = useUpdatePrefs(user.id);

  return (
    <div className="space-y-6 max-w-2xl mx-auto animate-fade-up">
      <div>
        <p className="text-sm text-muted-foreground">Your space</p>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
      </div>

      {/* Profile */}
      <section className="glass shadow-card rounded-2xl p-5">
        <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
          <UserIcon className="h-3.5 w-3.5" /> Profile
        </p>
        <div className="mt-4 flex items-center gap-4">
          <div className="relative">
            <div className="h-20 w-20 rounded-full overflow-hidden bg-muted ring-2 ring-primary/30">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-2xl font-display text-muted-foreground">
                  {(profile?.display_name?.[0] ?? "?").toUpperCase()}
                </div>
              )}
            </div>
            <button
              onClick={() => fileRef.current?.click()}
              className="absolute -bottom-1 -right-1 rounded-full bg-primary text-primary-foreground p-2 shadow-card"
              title="Change photo"
            >
              {saveProfile.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onPickPhoto(f);
                e.target.value = "";
              }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <label className="text-xs text-muted-foreground">Display name</label>
            <input
              value={display}
              onChange={(e) => setName(e.target.value)}
              placeholder={profile?.display_name ?? ""}
              className="mt-1 w-full rounded-xl bg-muted/40 border border-border/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <button
              onClick={() => name && saveProfile.mutate({ display_name: name.trim() })}
              disabled={!name.trim() || name.trim() === profile?.display_name || saveProfile.isPending}
              className="mt-3 rounded-full bg-primary text-primary-foreground px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              Save name
            </button>
          </div>
        </div>
      </section>

      {/* Install */}
      <section>
        <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5 mb-2">
          <Smartphone className="h-3.5 w-3.5" /> Install
        </p>
        <InstallButton />
      </section>

      {/* Notifications */}
      <section className="glass shadow-card rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5" /> Notifications
            </p>
            <h2 className="font-display text-xl font-semibold mt-1">What pings you</h2>
            <p className="text-xs text-muted-foreground mt-1">
              In-app shows a toast inside the app. Push pings you even when it's closed.
            </p>
          </div>
          <PushToggle compact />
        </div>

        <div className="mt-5 space-y-1">
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 pb-2 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
            <span>Event</span>
            <span className="text-center w-16">In-app</span>
            <span className="text-center w-16">Push</span>
          </div>
          {ROWS.map((row) => (
            <PrefRow
              key={row.kind}
              label={row.label}
              help={row.help}
              prefs={prefs}
              loading={prefsLoading}
              inAppKey={`in_app_${row.kind}` as keyof NotifPrefs}
              pushKey={`push_${row.kind}` as keyof NotifPrefs}
              onChange={(patch) => updatePrefs.mutate(patch)}
            />
          ))}
        </div>

        <p className="mt-4 text-[11px] text-muted-foreground flex items-center gap-1.5">
          <BellRing className="h-3 w-3" /> Push needs you to tap "Turn on notifications" once.
        </p>
      </section>
    </div>
  );
}

function PrefRow({
  label,
  help,
  prefs,
  loading,
  inAppKey,
  pushKey,
  onChange,
}: {
  label: string;
  help: string;
  prefs: NotifPrefs | undefined;
  loading: boolean;
  inAppKey: keyof NotifPrefs;
  pushKey: keyof NotifPrefs;
  onChange: (patch: Partial<NotifPrefs>) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 py-2.5 border-t border-border/40">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-[11px] text-muted-foreground">{help}</p>
      </div>
      <Toggle
        on={!!prefs?.[inAppKey]}
        disabled={loading}
        onChange={(v) => onChange({ [inAppKey]: v } as Partial<NotifPrefs>)}
      />
      <Toggle
        on={!!prefs?.[pushKey]}
        disabled={loading}
        onChange={(v) => onChange({ [pushKey]: v } as Partial<NotifPrefs>)}
      />
    </div>
  );
}

function Toggle({
  on,
  disabled,
  onChange,
}: {
  on: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!on)}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition disabled:opacity-50 ${
        on ? "bg-primary" : "bg-muted"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-background shadow transition ${
          on ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

async function compressImage(file: File, max: number): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Bad image"));
    i.src = URL.createObjectURL(file);
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.82);
}
