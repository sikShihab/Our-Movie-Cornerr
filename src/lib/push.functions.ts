import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type NotifKind = "add" | "watched" | "night";

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind: NotifKind;
};

export const notifyPartner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: PushPayload) => {
    if (!data || typeof data.title !== "string" || typeof data.body !== "string") {
      throw new Error("Invalid payload");
    }
    const kind = (["add", "watched", "night"] as const).includes(data.kind) ? data.kind : "add";
    return {
      title: data.title.slice(0, 100),
      body: data.body.slice(0, 280),
      url: typeof data.url === "string" ? data.url.slice(0, 200) : "/dashboard",
      tag: typeof data.tag === "string" ? data.tag.slice(0, 60) : "ourmovie",
      kind,
    } as PushPayload;
  })
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Find partner subs (everyone but the actor)
    const { data: subs, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("*")
      .neq("user_id", userId);
    if (error) throw error;
    if (!subs || subs.length === 0) return { sent: 0 };

    // Filter subs by partner's notification preferences for this kind
    const partnerIds = Array.from(new Set(subs.map((s) => s.user_id)));
    const { data: prefs } = await supabaseAdmin
      .from("notification_prefs")
      .select("*")
      .in("user_id", partnerIds);
    const prefKey = `push_${data.kind}` as "push_add" | "push_watched" | "push_night";
    const allowed = new Set(
      (prefs ?? [])
        .filter((p) => (p as Record<string, unknown>)[prefKey] !== false)
        .map((p) => p.user_id),
    );
    // Users with no row default to all-on (true)
    const eligible = subs.filter((s) => allowed.has(s.user_id) || !(prefs ?? []).find((p) => p.user_id === s.user_id));

    if (eligible.length === 0) return { sent: 0 };

    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
      return { sent: 0 };
    }

    const webpush = (await import("web-push")).default;
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:hello@example.com",
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY,
    );

    const payload = JSON.stringify({ title: data.title, body: data.body, url: data.url, tag: data.tag });
    let sent = 0;
    const dead: string[] = [];
    await Promise.all(
      eligible.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
          );
          sent++;
        } catch (e: unknown) {
          const status = (e as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) dead.push(s.endpoint);
        }
      }),
    );
    if (dead.length) {
      await supabaseAdmin.from("push_subscriptions").delete().in("endpoint", dead);
    }
    return { sent };
  });
