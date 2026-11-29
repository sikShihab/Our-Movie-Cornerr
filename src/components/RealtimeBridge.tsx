import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useNotifPrefs } from "@/lib/notification-prefs";

export function RealtimeBridge({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const { data: prefs } = useNotifPrefs(userId);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  useEffect(() => {
    const channel = supabase
      .channel("collab-bridge")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "watchlist" },
        async (payload) => {
          const row = payload.new as { added_by?: string; movie_id?: string };
          if (!row.added_by || row.added_by === userIdRef.current) return;
          // Always invalidate queries; only toast if pref allows
          qc.invalidateQueries({ queryKey: ["watchlist"] });
          qc.invalidateQueries({ queryKey: ["dashboard"] });
          if (prefsRef.current && !prefsRef.current.in_app_add) return;
          let title = "your partner";
          if (row.movie_id) {
            const { data: m } = await supabase
              .from("movies")
              .select("title")
              .eq("id", row.movie_id)
              .maybeSingle();
            if (m?.title) title = `"${m.title}"`;
          }
          toast(`💕 ${title} was added to your watchlist`);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "watchlist" },
        (payload) => {
          const oldRow = payload.old as { watched?: boolean };
          const newRow = payload.new as { watched?: boolean; added_by?: string };
          if (oldRow.watched !== newRow.watched && newRow.watched) {
            qc.invalidateQueries({ queryKey: ["watchlist"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
            if (prefsRef.current && !prefsRef.current.in_app_watched) return;
            toast("✓ A movie was just marked watched");
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "movie_nights" },
        (payload) => {
          const row = payload.new as { created_by?: string };
          if (!row.created_by || row.created_by === userIdRef.current) return;
          qc.invalidateQueries({ queryKey: ["nights"] });
          qc.invalidateQueries({ queryKey: ["dashboard"] });
          if (prefsRef.current && !prefsRef.current.in_app_night) return;
          toast("🎬 A new movie night was just planned");
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);

  return null;
}
