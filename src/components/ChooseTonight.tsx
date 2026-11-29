import { useState, useEffect, useRef } from "react";
import { Dices, Sparkles, X } from "lucide-react";
import { TMDB_IMG } from "@/lib/movies";

type Item = {
  id: string;
  movies: {
    id: string;
    title: string;
    poster_path: string | null;
    runtime: number | null;
    release_date: string | null;
  } | null;
};

export function ChooseTonight({ items }: { items: Item[] }) {
  const pool = items.filter((i) => i.movies);
  const [spinning, setSpinning] = useState(false);
  const [pick, setPick] = useState<Item | null>(null);
  const [reel, setReel] = useState<Item | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const spin = () => {
    if (pool.length === 0) return;
    setPick(null);
    setSpinning(true);
    timer.current && clearInterval(timer.current);
    timer.current = setInterval(() => {
      setReel(pool[Math.floor(Math.random() * pool.length)]);
    }, 90);
    setTimeout(() => {
      timer.current && clearInterval(timer.current);
      const winner = pool[Math.floor(Math.random() * pool.length)];
      setReel(winner);
      setPick(winner);
      setSpinning(false);
    }, 2400);
  };

  const reset = () => {
    setPick(null);
    setReel(null);
  };

  const shown = pick ?? reel;
  const m = shown?.movies;
  const img = m ? TMDB_IMG(m.poster_path, "w342") : null;

  return (
    <div className="glass shadow-card rounded-2xl p-5 overflow-hidden relative">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Tonight's Pick
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold">Can't decide?</h2>
          <p className="text-sm text-muted-foreground">Let fate choose from your shared watchlist.</p>
        </div>
        {(pick || reel) && !spinning && (
          <button onClick={reset} className="p-1.5 rounded-full bg-muted text-muted-foreground hover:text-foreground" title="Reset">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-5 flex items-center gap-5">
        <div className={`relative w-28 aspect-[2/3] rounded-xl overflow-hidden shrink-0 bg-muted ${spinning ? "animate-pulse-glow" : ""}`}>
          {img ? (
            <img
              key={shown?.id ?? "none"}
              src={img}
              alt={m?.title ?? ""}
              className={`h-full w-full object-cover ${spinning ? "animate-reel" : pick ? "animate-scale-in" : ""}`}
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center text-muted-foreground/40">
              <Dices className="h-10 w-10" />
            </div>
          )}
          {spinning && <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/10 to-transparent animate-reel-overlay" />}
        </div>

        <div className="flex-1 min-w-0">
          {pool.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add a few movies to your watchlist first.</p>
          ) : pick && m ? (
            <div className="animate-fade-in">
              <p className="text-xs text-primary font-semibold uppercase tracking-wider">It's a date</p>
              <h3 className="mt-1 font-display text-2xl font-semibold line-clamp-2">{m.title}</h3>
              <p className="text-xs text-muted-foreground mt-1">
                {m.release_date?.slice(0, 4) || "—"} {m.runtime ? `· ${m.runtime}m` : ""}
              </p>
              <button
                onClick={spin}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-1.5 text-xs font-semibold hover:bg-muted/70"
              >
                <Dices className="h-3.5 w-3.5" /> Spin again
              </button>
            </div>
          ) : spinning ? (
            <div>
              <p className="text-sm text-muted-foreground">Shuffling {pool.length} movies…</p>
              <p className="font-display text-xl line-clamp-1 mt-1">{shown?.movies?.title ?? "…"}</p>
            </div>
          ) : (
            <button
              onClick={spin}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 transition"
            >
              <Dices className="h-4 w-4" /> Choose Tonight's Movie
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
