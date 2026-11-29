import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Film, Clock, Heart, Plus, CalendarHeart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { TMDB_IMG } from "@/lib/movies";
import { ChooseTonight } from "@/components/ChooseTonight";
import { Suggestions } from "@/components/Suggestions";
import { InviteCard } from "@/components/InviteCard";
import { PushToggle } from "@/components/PushToggle";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "Your movie corner — Our Movie Corner" },
    { name: "description", content: "See your shared watchlist, movie-night plans, and picks for your next evening together." },
    { property: "og:title", content: "Your movie corner — Our Movie Corner" },
    { property: "og:description", content: "See your shared watchlist, movie-night plans, and picks for your next evening together." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

function Dashboard() {
  const { user } = Route.useRouteContext();

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const [wl, profiles, nights] = await Promise.all([
        supabase.from("watchlist").select("*, movies(*)").order("created_at", { ascending: false }),
        supabase.from("profiles").select("*"),
        supabase
          .from("movie_nights")
          .select("*, movies(*)")
          .eq("completed", false)
          .gte("scheduled_for", new Date().toISOString())
          .order("scheduled_for", { ascending: true })
          .limit(3),
      ]);
      const items = wl.data ?? [];
      const watched = items.filter((i) => i.watched);
      const totalMinutes = watched.reduce((sum, i) => sum + (i.movies?.runtime ?? 0), 0);
      return {
        total: items.length,
        watched: watched.length,
        pending: items.length - watched.length,
        hours: Math.round(totalMinutes / 60),
        recent: items.slice(0, 6),
        unwatched: items.filter((i) => !i.watched),
        profiles: profiles.data ?? [],
        upcoming: nights.data ?? [],
        existingTmdbIds: new Set(items.map((i) => i.movies?.tmdb_id).filter((v): v is number => typeof v === "number")),
      };
    },
  });

  const me = data?.profiles.find((p) => p.user_id === user.id);

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Welcome back</p>
          <h1 className="font-display text-4xl font-semibold">
            Hi {me?.display_name ?? "love"} <span className="text-primary">♥</span>
          </h1>
        </div>
        <div className="hidden sm:block">
          <PushToggle />
        </div>
      </div>

      <InviteCard userId={user.id} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Film} label="In watchlist" value={data?.total ?? 0} loading={isLoading} />
        <Stat icon={Heart} label="Watched" value={data?.watched ?? 0} loading={isLoading} />
        <Stat icon={Clock} label="Hours together" value={data?.hours ?? 0} loading={isLoading} />
        <Stat icon={Plus} label="To watch" value={data?.pending ?? 0} loading={isLoading} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChooseTonight items={data?.unwatched ?? []} />

        <div className="glass shadow-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
                <CalendarHeart className="h-3.5 w-3.5" /> Upcoming nights
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold">Planned together</h2>
            </div>
            <Link to="/nights" className="text-sm text-primary hover:underline">Plan →</Link>
          </div>
          <div className="mt-4 space-y-2">
            {isLoading ? (
              <div className="h-20 rounded-xl skeleton" />
            ) : data?.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">No nights planned yet. Pick a date ♥</p>
            ) : (
              data?.upcoming.map((n) => {
                const d = new Date(n.scheduled_for);
                const img = TMDB_IMG(n.movies?.poster_path ?? null, "w200");
                return (
                  <div key={n.id} className="flex items-center gap-3 rounded-xl bg-muted/40 p-2">
                    <div className="w-10 h-14 rounded-md bg-muted overflow-hidden shrink-0">
                      {img && <img src={img} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-primary font-semibold uppercase tracking-wider">
                        {d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} ·{" "}
                        {d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                      <p className="text-sm font-medium line-clamp-1">{n.movies?.title ?? "Surprise pick"}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <Suggestions userId={user.id} existingTmdbIds={data?.existingTmdbIds ?? new Set()} />


      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-semibold">Recently added</h2>
          <Link to="/watchlist" className="text-sm text-primary hover:underline">See all →</Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl skeleton" />
            ))}
          </div>
        ) : data?.recent.length === 0 ? (
          <div className="glass rounded-2xl p-10 text-center">
            <Film className="mx-auto h-10 w-10 text-muted-foreground/50" />
            <p className="mt-3 font-medium">No movies yet</p>
            <p className="text-sm text-muted-foreground">Add the first one to your shared list.</p>
            <Link
              to="/watchlist"
              className="mt-4 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
            >
              Add a movie
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {data?.recent.map((item) => {
              const m = item.movies;
              const img = TMDB_IMG(m?.poster_path ?? null, "w342");
              return (
                <div key={item.id} className="group relative aspect-[2/3] overflow-hidden rounded-xl shadow-card">
                  {img ? (
                    <img src={img} alt={m?.title ?? ""} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
                  ) : (
                    <div className="h-full w-full bg-muted flex items-center justify-center text-xs text-muted-foreground p-2 text-center">
                      {m?.title}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3">
                    <p className="text-xs font-semibold line-clamp-2">{m?.title}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value, loading }: { icon: typeof Film; label: string; value: number; loading: boolean }) {
  return (
    <div className="glass shadow-card rounded-2xl p-5">
      <Icon className="h-5 w-5 text-primary" />
      <p className="mt-3 text-xs text-muted-foreground uppercase tracking-wider">{label}</p>
      {loading ? (
        <div className="mt-1 h-8 w-16 rounded skeleton" />
      ) : (
        <p className="mt-1 font-display text-3xl font-semibold">{value}</p>
      )}
    </div>
  );
}
