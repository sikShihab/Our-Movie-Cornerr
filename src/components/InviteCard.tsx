import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Check, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function InviteCard({ userId }: { userId: string }) {
  const [copied, setCopied] = useState(false);

  const { data } = useQuery({
    queryKey: ["invite-status", userId],
    queryFn: async () => {
      const [{ count }, { data: mine }] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("profiles").select("invite_code").eq("user_id", userId).maybeSingle(),
      ]);
      return { totalProfiles: count ?? 0, code: mine?.invite_code ?? null };
    },
  });

  if (!data || data.totalProfiles >= 2 || !data.code) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.code!);
      setCopied(true);
      toast.success("Invite code copied ♥");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy");
    }
  };

  return (
    <div className="glass shadow-card rounded-2xl p-5 border border-primary/30 bg-gradient-to-br from-primary/5 to-transparent">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-primary/15 p-2">
          <Sparkles className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs uppercase tracking-wider text-primary font-semibold">Invite your other half</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Share this code with her. She enters it when signing up to join your corner.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <code className="flex-1 rounded-lg bg-background/60 border border-border px-4 py-2.5 font-mono text-xl font-bold tracking-[0.3em] text-center">
              {data.code}
            </code>
            <button
              onClick={copy}
              className="rounded-lg bg-primary text-primary-foreground px-3 py-2.5 text-sm font-semibold hover:opacity-90"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
