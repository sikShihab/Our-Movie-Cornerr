import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Sparkles, Check, Loader2, Flame, Star, Clapperboard, Tv } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  getTrending,
  getTopRated,
  getNowPlaying,
  getPopularTv,
  getMovieDetails,
  type TmdbSearchResult,
} from "@/lib/tmdb.functions";
import { notifyPartner } from "@/lib/push.functions";
import { TMDB_IMG } from "@/lib/movies";
import { toast } from "sonner";

type Category = "hot" | "top" | "new" | "tv";

const CATEGORIES: { id: Category; label: string; icon: typeof Flame }[] = [
  { id: "hot", label: "Hot this week", icon: Flame },
  { id: "top", label: "Top rated", icon: Star },
  { id: "new", label: "In cinemas", icon: Clapperboard },
  { id: "tv", label: "Trending TV", icon: Tv },
];

export function Suggestions({ userId, existingTmdbIds }: { userId: string; existingTmdbIds: Set<number> }) {
  const qc = useQueryClient();
  const [cat, setCat] = useState<Category>("hot");

  const trending = useServerFn(getTrending);
  const topRated = useServerFn(getTopRated);
  const nowPlaying = useServerFn(getNowPlaying);
  const popularTv = useServerFn(getPopularTv);
  const details = useServerFn(getMovieDetails);
  const notify = useServerFn(notifyPartner);

  const fetcher = {
    hot: trending,
    top: topRated,
    new: nowPlaying,
    tv: popularTv,
  }[cat];

  const { data, isLoading } = useQuery({
    queryKey: ["suggestions", cat],
    queryFn: () => fetcher(),
    staleTime: 1000 * 60 * 60,
  });

  const add = useMutation({
    mutationFn: async (item: TmdbSearchResult) => {
      // TV items won't have movie details endpoint compat; use what we have
      let payload: Parameters<typeof supabase.from>[0] extends "movies" ? unknown : unknown;
      try {
        const m = await details({ data: { tmdbId: item.id } });
        payload = m;
      } catch {
        payload = {
          tmdb_id: item.id,
          title: item.title,
          overview: item.overview,
          poster_path: item.poster_path,
          backdrop_path: item.backdrop_path,
          release_date: item.release_date || null,
          runtime: null,
          tmdb_rating: item.vote_average,
          genres: [],
        };
      }
      const { data: existing } = await supabase
        .from("movies")
        .select("id")
        .eq("tmdb_id", item.id)
        .maybeSingle();
      let movieId = existing?.id;
      if (!movieId) {
        const { data: ins, error } = await supabase
          .from("movies")
          .insert(payload as never)
          .select("id")
          .single();
        if (error) throw error;
        movieId = ins.id;
      }
      const { error: wlErr } = await supabase
        .from("watchlist")
        .insert({ movie_id: movieId, added_by: userId, priority: "watch_soon" });
      if (wlErr) {
        if (wlErr.code === "23505") throw new Error("Already in your watchlist");
        throw wlErr;
      }
      return { title: item.title };
    },
    onSuccess: ({ title }) => {
      toast.success("Suggested to your corner ♥");
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["watchlist"] });
      notify({
        data: {
          title: "New suggestion 💕",
          body: `"${title}" was just added to your watchlist`,
          url: "/watchlist",
          tag: "watchlist-add",
          kind: "add",
        },
      }).catch(() => {});
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  return (
    <section>
      <div className="flex items-end justify-between mb-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> For you two
          </p>
          <h2 className="font-display text-xl font-semibold mt-0.5">Suggestions to watch together</h2>
        </div>
      </div>

      <div className="-mx-4 px-4 flex gap-2 overflow-x-auto pb-3 scrollbar-none">
        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const active = cat === id;
          return (
            <button
              key={id}
              onClick={() => setCat(id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/40 text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="w-32 aspect-[2/3] rounded-xl skeleton shrink-0" />
          ))}
        </div>
      ) : (
        <div className="-mx-4 px-4 flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-none">
          {data?.results.map((r) => {
            const img = TMDB_IMG(r.poster_path, "w342");
            const added = existingTmdbIds.has(r.id);
            const isPending = add.isPending && add.variables?.id === r.id;
            return (
              <div key={r.id} className="w-32 shrink-0 snap-start">
                <div className="relative aspect-[2/3] rounded-xl overflow-hidden shadow-card bg-muted">
                  {img ? (
                    <img src={img} alt={r.title} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-xs p-2 text-center">
                      {r.title}
                    </div>
                  )}
                  <button
                    onClick={() => !added && add.mutate(r)}
                    disabled={added || isPending}
                    className={`absolute bottom-2 right-2 rounded-full p-2 shadow-card transition ${
                      added
                        ? "bg-primary/80 text-primary-foreground"
                        : "bg-background/80 backdrop-blur hover:bg-primary hover:text-primary-foreground"
                    }`}
                    title={added ? "Already in your list" : "Suggest to her/him"}
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : added ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-xs font-medium line-clamp-2">{r.title}</p>
                <p className="text-[10px] text-muted-foreground">
                  {r.release_date?.slice(0, 4) || "—"}
                  {r.vote_average ? ` · ★ ${r.vote_average.toFixed(1)}` : ""}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
