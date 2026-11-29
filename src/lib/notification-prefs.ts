import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { NotifKind } from "@/lib/push.functions";

export interface NotifPrefs {
  in_app_add: boolean;
  in_app_watched: boolean;
  in_app_night: boolean;
  push_add: boolean;
  push_watched: boolean;
  push_night: boolean;
}

export const DEFAULT_PREFS: NotifPrefs = {
  in_app_add: true,
  in_app_watched: true,
  in_app_night: true,
  push_add: true,
  push_watched: true,
  push_night: true,
};

export function useNotifPrefs(userId: string | undefined) {
  return useQuery({
    queryKey: ["notif-prefs", userId],
    enabled: !!userId,
    queryFn: async (): Promise<NotifPrefs> => {
      const { data, error } = await supabase
        .from("notification_prefs")
        .select("*")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        await supabase.from("notification_prefs").insert({ user_id: userId! });
        return DEFAULT_PREFS;
      }
      return {
        in_app_add: data.in_app_add,
        in_app_watched: data.in_app_watched,
        in_app_night: data.in_app_night,
        push_add: data.push_add,
        push_watched: data.push_watched,
        push_night: data.push_night,
      };
    },
  });
}

export function useUpdatePrefs(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<NotifPrefs>) => {
      const { error } = await supabase
        .from("notification_prefs")
        .upsert({ user_id: userId, ...patch }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: (_, patch) => {
      qc.setQueryData<NotifPrefs>(["notif-prefs", userId], (old) =>
        old ? { ...old, ...patch } : { ...DEFAULT_PREFS, ...patch },
      );
    },
  });
}

export function inAppKeyFor(kind: NotifKind): keyof NotifPrefs {
  return (`in_app_${kind}` as keyof NotifPrefs);
}
