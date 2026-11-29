import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const TMDB_BASE = "https://api.themoviedb.org/3";

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY not configured");
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const isV4Token = key.length > 40 || key.startsWith("eyJ");
  const headers: Record<string, string> = { accept: "application/json" };
  if (isV4Token) {
    headers.Authorization = `Bearer ${key}`;
  } else {
    url.searchParams.set("api_key", key);
  }

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`TMDB error ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

export interface TmdbSearchResult {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  genre_ids: number[];
}

interface TmdbTvRaw {
  id: number;
  name?: string;
  title?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date?: string;
  release_date?: string;
  vote_average: number;
  genre_ids: number[];
}

function normalizeTv(items: TmdbTvRaw[]): TmdbSearchResult[] {
  return items.map((m) => ({
    id: m.id,
    title: m.name || m.title || "",
    overview: m.overview,
    poster_path: m.poster_path,
    backdrop_path: m.backdrop_path,
    release_date: m.first_air_date || m.release_date || "",
    vote_average: m.vote_average,
    genre_ids: m.genre_ids,
  }));
}

export const searchMovies = createServerFn({ method: "POST" })
  .inputValidator((d: { query: string }) => z.object({ query: z.string().min(1).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const res = await tmdb<{ results: TmdbSearchResult[] }>("/search/movie", {
      query: data.query,
      include_adult: "false",
    });
    return { results: res.results.slice(0, 12) };
  });

export const getTrending = createServerFn({ method: "GET" }).handler(async () => {
  const res = await tmdb<{ results: TmdbSearchResult[] }>("/trending/movie/week");
  return { results: res.results.slice(0, 16) };
});

export const getTopRated = createServerFn({ method: "GET" }).handler(async () => {
  const res = await tmdb<{ results: TmdbSearchResult[] }>("/movie/top_rated");
  return { results: res.results.slice(0, 16) };
});

export const getNowPlaying = createServerFn({ method: "GET" }).handler(async () => {
  const res = await tmdb<{ results: TmdbSearchResult[] }>("/movie/now_playing");
  return { results: res.results.slice(0, 16) };
});

export const getPopularTv = createServerFn({ method: "GET" }).handler(async () => {
  const res = await tmdb<{ results: TmdbTvRaw[] }>("/trending/tv/week");
  return { results: normalizeTv(res.results).slice(0, 16) };
});

export const getMovieDetails = createServerFn({ method: "POST" })
  .inputValidator((d: { tmdbId: number }) => z.object({ tmdbId: z.number().int().positive() }).parse(d))
  .handler(async ({ data }) => {
    const m = await tmdb<{
      id: number;
      title: string;
      overview: string;
      poster_path: string | null;
      backdrop_path: string | null;
      release_date: string;
      runtime: number;
      vote_average: number;
      genres: { id: number; name: string }[];
    }>(`/movie/${data.tmdbId}`);
    return {
      tmdb_id: m.id,
      title: m.title,
      overview: m.overview,
      poster_path: m.poster_path,
      backdrop_path: m.backdrop_path,
      release_date: m.release_date || null,
      runtime: m.runtime || null,
      tmdb_rating: m.vote_average,
      genres: m.genres.map((g) => g.name),
    };
  });
