import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useEffect, useRef } from "react";
import { Search, Plus, Trash2, Check, Film, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { searchMovies, getMovieDetails } from "@/lib/tmdb.functions";
import { notifyPartner } from "@/lib/push.functions";
import { TMDB_IMG, PRIORITY_LABELS, type Priority } from "@/lib/movies";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/watchlist")({
  head: () => ({ meta: [
    { title: "Shared watchlist — Our Movie Corner" },
    { name: "description", content: "Explore and organize the movies you and your partner want to watch together." },
    { property: "og:title", content: "Shared watchlist — Our Movie Corner" },
    { property: "og:description", content: "Explore and organize the movies you and your partner want to watch together." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: WatchlistPage,
});

function WatchlistPage() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const search = useServerFn(searchMovies);
  const details = useServerFn(getMovieDetails);
  const notify = useServerFn(notifyPartner);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchMovies>>["results"]>([]);
  const [suggestions, setSuggestions] = useState<Awaited<ReturnType<typeof searchMovies>>["results"]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "watched">("all");
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestSeq = useRef(0);

  const { data: items = [], isLoading } = useQuery({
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

  useEffect(() => {
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    const q = query.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const seq = ++suggestSeq.current;
    suggestTimer.current = setTimeout(async () => {
      try {
        const res = await search({ data: { query: q } });
        if (seq === suggestSeq.current) setSuggestions(res.results.slice(0, 6));
      } catch {
        /* silent */
      }
    }, 280);
    return () => {
      if (suggestTimer.current) clearTimeout(suggestTimer.current);
    };
  }, [query, search]);

  const onSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setShowSuggest(false);
    setSearching(true);
    try {
      const res = await search({ data: { query } });
      setResults(res.results);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const addMutation = useMutation({
    mutationFn: async (tmdbId: number) => {
      const m = await details({ data: { tmdbId } });
      const { data: existing } = await supabase.from("movies").select("id").eq("tmdb_id", m.tmdb_id).maybeSingle();
      let movieId = existing?.id;
      if (!movieId) {
        const { data: ins, error } = await supabase.from("movies").insert(m).select("id").single();
        if (error) throw error;
        movieId = ins.id;
      }
      const { error: wlErr } = await supabase
        .from("watchlist")
        .insert({ movie_id: movieId, added_by: user.id, priority: "watch_soon" });
      if (wlErr) {
        if (wlErr.code === "23505") throw new Error("Already in your watchlist");
        throw wlErr;
      }
      return { title: m.title };
    },
    onSuccess: ({ title }) => {
      toast.success("Added to your corner ♥");
      qc.invalidateQueries({ queryKey: ["watchlist"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      notify({
        data: {
          title: "New movie added 💕",
          body: `"${title}" was just added to your watchlist`,
          url: "/watchlist",
          tag: "watchlist-add",
          kind: "add",
        },
      }).catch(() => {});
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Failed"),
  });

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("watchlist").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["watchlist"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const toggleWatched = useMutation({
    mutationFn: async ({ id, watched, title }: { id: string; watched: boolean; title?: string }) => {
      const { error } = await supabase.from("watchlist").update({ watched }).eq("id", id);
      if (error) throw error;
      return { watched, title };
    },
    onSuccess: ({ watched, title }) => {
      qc.invalidateQueries({ queryKey: ["watchlist"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      if (watched && title) {
        notify({
          data: {
            title: "Marked watched ✓",
            body: `"${title}" was just marked watched`,
            url: "/watchlist",
            tag: "watchlist-watched",
            kind: "watched",
          },
        }).catch(() => {});
      }
    },
  });

  const setPriority = useMutation({
    mutationFn: async ({ id, priority }: { id: string; priority: Priority }) => {
      const { error } = await supabase.from("watchlist").update({ priority }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const filtered = items.filter((i) =>
    filter === "all" ? true : filter === "watched" ? i.watched : !i.watched,
  );

  return (
    <div className="space-y-8 animate-fade-up">
      <div>
        <h1 className="font-display text-4xl font-semibold">Watchlist</h1>
        <p className="text-sm text-muted-foreground mt-1">Search TMDB and build your shared library.</p>
      </div>

      <form onSubmit={onSearch} className="glass shadow-card rounded-2xl p-4 flex gap-2 relative">
        <div className="flex-1 flex items-center gap-2 px-3 relative">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowSuggest(true);
            }}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
            placeholder="Search a movie title..."
            className="w-full bg-transparent py-2 text-sm outline-none"
          />
          {showSuggest && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 z-20 glass shadow-card rounded-xl overflow-hidden border border-border/40 animate-fade-in">
              {suggestions.map((s) => {
                const img = TMDB_IMG(s.poster_path, "w200");
                return (
                  <button
                    type="button"
                    key={s.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery(s.title);
                      setShowSuggest(false);
                      addMutation.mutate(s.id);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-muted/60 transition"
                  >
                    <div className="w-8 h-12 rounded bg-muted overflow-hidden shrink-0">
                      {img && <img src={img} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium line-clamp-1">{s.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {s.release_date?.slice(0, 4) || "—"}
                        {s.vote_average ? ` · ★ ${s.vote_average.toFixed(1)}` : ""}
                      </p>
                    </div>
                    <Plus className="h-4 w-4 text-primary shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <button
          disabled={searching}
          className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 inline-flex items-center gap-1"
        >
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
        </button>
      </form>

      {results.length > 0 && (
        <section>
          <h2 className="font-display text-lg mb-3">Search results</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {results.map((r) => {
              const img = TMDB_IMG(r.poster_path, "w342");
              return (
                <div key={r.id} className="group glass rounded-xl overflow-hidden shadow-card">
                  <div className="aspect-[2/3] bg-muted">
                    {img ? (
                      <img src={img} alt={r.title} className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs p-2 text-center">{r.title}</div>
                    )}
                  </div>
                  <div className="p-3 space-y-2">
                    <p className="text-xs font-semibold line-clamp-2">{r.title}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {r.release_date?.slice(0, 4) || "—"}
                    </p>
                    <button
                      disabled={addMutation.isPending}
                      onClick={() => addMutation.mutate(r.id)}
                      className="w-full flex items-center justify-center gap-1 rounded-full bg-primary/90 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg">Your library</h2>
          <div className="flex gap-1 glass rounded-full p-1 text-xs">
            {(["all", "pending", "watched"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-full capitalize transition ${
                  filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-64 rounded-2xl skeleton" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Film className="mx-auto h-10 w-10 text-muted-foreground/50" />
            <p className="mt-3 font-medium">Nothing here yet</p>
            <p className="text-sm text-muted-foreground">Search above to add your first movie.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const m = item.movies;
              if (!m) return null;
              const img = TMDB_IMG(m.poster_path, "w342");
              return (
                <div key={item.id} className="group glass shadow-card rounded-2xl overflow-hidden flex">
                  <div className="w-28 shrink-0 bg-muted">
                    {img ? (
                      <img src={img} alt={m.title} className="h-full w-full object-cover" loading="lazy" />
                    ) : null}
                  </div>
                  <div className="flex-1 p-4 flex flex-col gap-2 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm line-clamp-1">{m.title}</h3>
                        <p className="text-[11px] text-muted-foreground">
                          {m.release_date?.slice(0, 4) || "—"} · {m.runtime ? `${m.runtime}m` : ""}
                          {m.tmdb_rating ? ` · ★ ${m.tmdb_rating.toFixed(1)}` : ""}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={() => toggleWatched.mutate({ id: item.id, watched: !item.watched, title: m.title })}
                          className={`p-1.5 rounded-full transition ${
                            item.watched ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                          title={item.watched ? "Mark unwatched" : "Mark watched"}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => removeMutation.mutate(item.id)}
                          className="p-1.5 rounded-full bg-muted text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {m.genres && m.genres.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {m.genres.slice(0, 3).map((g) => (
                          <span key={g} className="text-[10px] rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                    <select
                      value={item.priority}
                      onChange={(e) => setPriority.mutate({ id: item.id, priority: e.target.value as Priority })}
                      className="mt-auto rounded-md bg-input/40 border border-border px-2 py-1 text-xs outline-none"
                    >
                      {(Object.keys(PRIORITY_LABELS) as Priority[]).map((p) => (
                        <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
                      ))}
                    </select>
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
