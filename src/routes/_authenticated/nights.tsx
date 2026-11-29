import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarHeart, Trash2, Check, Film, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { TMDB_IMG } from "@/lib/movies";
import { notifyPartner } from "@/lib/push.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/nights")({
  head: () => ({ meta: [
    { title: "Movie night planner — Our Movie Corner" },
    { name: "description", content: "Schedule upcoming movie nights and keep your shared plans in one place." },
    { property: "og:title", content: "Movie night planner — Our Movie Corner" },
    { property: "og:description", content: "Schedule upcoming movie nights and keep your shared plans in one place." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: NightsPage,
});

function NightsPage() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const notify = useServerFn(notifyPartner);

  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(20, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [movieId, setMovieId] = useState<string>("");
  const [notes, setNotes] = useState("");

  const { data: watchlist = [] } = useQuery({
    queryKey: ["watchlist"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("watchlist")
        .select("*, movies(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: nights = [], isLoading } = useQuery({
    queryKey: ["nights"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("movie_nights")
        .select("*, movies(*)")
        .order("scheduled_for", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const createNight = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("movie_nights").insert({
        scheduled_for: new Date(date).toISOString(),
        movie_id: movieId || null,
        notes: notes || null,
        created_by: user.id,
      });
      if (error) throw error;
      return { when: new Date(date) };
    },
    onSuccess: ({ when }) => {
      toast.success("Date night planned ♥");
      setMovieId("");
      setNotes("");
      qc.invalidateQueries({ queryKey: ["nights"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      const whenStr = when.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      notify({
        data: {
          title: "🎬 New movie night planned",
          body: `Save the date — ${whenStr}`,
          url: "/nights",
          tag: "night-planned",
          kind: "night",
        },
      }).catch(() => {});
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const toggleDone = useMutation({
    mutationFn: async ({ id, completed }: { id: string; completed: boolean }) => {
      const { error } = await supabase.from("movie_nights").update({ completed }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nights"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("movie_nights").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["nights"] });
    },
  });

  const now = Date.now();
  const upcoming = nights.filter((n) => !n.completed && new Date(n.scheduled_for).getTime() >= now);
  const past = nights.filter((n) => n.completed || new Date(n.scheduled_for).getTime() < now);

  return (
    <div className="space-y-8 animate-fade-up">
      <div>
        <h1 className="font-display text-4xl font-semibold">Movie Nights</h1>
        <p className="text-sm text-muted-foreground mt-1">Plan the next one together.</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createNight.mutate();
        }}
        className="glass shadow-card rounded-2xl p-5 grid gap-3 md:grid-cols-[1fr_1fr_auto]"
      >
        <div>
          <label className="text-xs text-muted-foreground">When</label>
          <input
            type="datetime-local"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-lg bg-input/40 border border-border px-3 py-2 text-sm outline-none"
            required
          />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Pick a movie (optional)</label>
          <select
            value={movieId}
            onChange={(e) => setMovieId(e.target.value)}
            className="mt-1 w-full rounded-lg bg-input/40 border border-border px-3 py-2 text-sm outline-none"
          >
            <option value="">— Surprise us —</option>
            {watchlist.map((w) =>
              w.movies ? (
                <option key={w.id} value={w.movies.id}>
                  {w.movies.title}
                </option>
              ) : null,
            )}
          </select>
        </div>
        <button
          disabled={createNight.isPending}
          className="self-end rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 inline-flex items-center gap-2"
        >
          <Plus className="h-4 w-4" /> Plan
        </button>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Snacks? Outfit? Cozy spot?"
          rows={2}
          className="md:col-span-3 rounded-lg bg-input/40 border border-border px-3 py-2 text-sm outline-none resize-none"
        />
      </form>

      <NightSection title="Upcoming" nights={upcoming} loading={isLoading} onDone={toggleDone.mutate} onRemove={remove.mutate} />
      <NightSection title="Past" nights={past} loading={isLoading} onDone={toggleDone.mutate} onRemove={remove.mutate} muted />
    </div>
  );
}

function NightSection({
  title,
  nights,
  loading,
  onDone,
  onRemove,
  muted,
}: {
  title: string;
  nights: any[];
  loading: boolean;
  onDone: (v: { id: string; completed: boolean }) => void;
  onRemove: (id: string) => void;
  muted?: boolean;
}) {
  return (
    <section>
      <h2 className="font-display text-lg mb-3">{title}</h2>
      {loading ? (
        <div className="h-24 rounded-2xl skeleton" />
      ) : nights.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
          <CalendarHeart className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
          Nothing here yet.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {nights.map((n) => {
            const m = n.movies;
            const img = TMDB_IMG(m?.poster_path ?? null, "w200");
            const d = new Date(n.scheduled_for);
            return (
              <div key={n.id} className={`glass shadow-card rounded-2xl overflow-hidden flex ${muted ? "opacity-70" : ""}`}>
                <div className="w-20 shrink-0 bg-muted">
                  {img ? <img src={img} alt={m?.title ?? ""} className="h-full w-full object-cover" /> : (
                    <div className="flex h-full items-center justify-center"><Film className="h-6 w-6 text-muted-foreground/40" /></div>
                  )}
                </div>
                <div className="flex-1 p-4 min-w-0">
                  <p className="text-xs text-primary font-semibold uppercase tracking-wider">
                    {d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} ·{" "}
                    {d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  <h3 className="mt-1 font-semibold text-sm line-clamp-1">{m?.title ?? "Surprise pick"}</h3>
                  {n.notes && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{n.notes}</p>}
                </div>
                <div className="flex flex-col gap-1 p-2">
                  <button
                    onClick={() => onDone({ id: n.id, completed: !n.completed })}
                    className={`p-1.5 rounded-full transition ${n.completed ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                    title="Mark done"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onRemove(n.id)}
                    className="p-1.5 rounded-full bg-muted text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
