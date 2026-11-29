import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const TMDB_BASE = "https://api.themoviedb.org/3";

function hasTmdbKey(): boolean {
  return Boolean(process.env.TMDB_API_KEY);
}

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

interface FallbackMovie extends TmdbSearchResult {
  runtime: number | null;
  genres: string[];
  category: "hot" | "top" | "new" | "tv";
}

const FALLBACK_CATALOG: FallbackMovie[] = [
  {
    id: 313369,
    title: "La La Land",
    overview: "Mia, an aspiring actress, serves lattes to movie stars in between auditions and Sebastian, a jazz musician, scrapes by playing cocktail party gigs in dingy bars.",
    poster_path: "/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg",
    backdrop_path: "/nl695POyEJZ9V7w6R1vL4q4t7nA.jpg",
    release_date: "2016-11-29",
    vote_average: 7.9,
    genre_ids: [35, 18, 10749],
    runtime: 128,
    genres: ["Comedy", "Drama", "Romance"],
    category: "hot",
  },
  {
    id: 122906,
    title: "About Time",
    overview: "The night after another unsatisfactory New Year party, Tim's father tells him that the men in his family have always had the ability to travel through time.",
    poster_path: "/iR6bSYoD5W6mF3zT1kL0p2jZ4cB.jpg",
    backdrop_path: null,
    release_date: "2013-09-04",
    vote_average: 7.9,
    genre_ids: [18, 10749, 14],
    runtime: 123,
    genres: ["Drama", "Romance", "Fantasy"],
    category: "hot",
  },
  {
    id: 76,
    title: "Before Sunrise",
    overview: "A young man and woman meet on a train in Europe, and wind up spending one evening together in Vienna.",
    poster_path: "/kf1Jb1c2JAOqjuzA3H4oDM263uB.jpg",
    backdrop_path: null,
    release_date: "1995-01-27",
    vote_average: 8.0,
    genre_ids: [18, 10749],
    runtime: 101,
    genres: ["Drama", "Romance"],
    category: "top",
  },
  {
    id: 38,
    title: "Eternal Sunshine of the Spotless Mind",
    overview: "Joel Barish, heartbroken that his girlfriend underwent a procedure to erase him from her memory, decides to do the same.",
    poster_path: "/5MwkWH9tYHv3mV9OdYTMR5qreIz.jpg",
    backdrop_path: null,
    release_date: "2004-03-19",
    vote_average: 8.1,
    genre_ids: [878, 18, 10749],
    runtime: 108,
    genres: ["Science Fiction", "Drama", "Romance"],
    category: "top",
  },
  {
    id: 152601,
    title: "Her",
    overview: "In the not so distant future, Theodore, a lonely writer, purchases a newly developed operating system designed to meet the user's every need.",
    poster_path: "/lEIaL12hSkqqe83kgADkbUqEnvk.jpg",
    backdrop_path: null,
    release_date: "2013-12-18",
    vote_average: 7.9,
    genre_ids: [10749, 878, 18],
    runtime: 126,
    genres: ["Romance", "Science Fiction", "Drama"],
    category: "top",
  },
  {
    id: 666277,
    title: "Past Lives",
    overview: "Nora and Hae Sung, two deeply connected childhood friends, are wrested apart after Nora's family emigrates from South Korea.",
    poster_path: "/k3waqVXSnvCZWfJYNtdamTgTtTA.jpg",
    backdrop_path: null,
    release_date: "2023-06-02",
    vote_average: 7.8,
    genre_ids: [18, 10749],
    runtime: 106,
    genres: ["Drama", "Romance"],
    category: "new",
  },
  {
    id: 194,
    title: "Amélie",
    overview: "At a tiny Parisian café, the adorable yet painfully shy Amélie accidentally discovers a gift for helping others.",
    poster_path: "/nSxDa3M9aMvGVLoItzWTepQ5h5d.jpg",
    backdrop_path: null,
    release_date: "2001-04-25",
    vote_average: 7.9,
    genre_ids: [35, 10749],
    runtime: 122,
    genres: ["Comedy", "Romance"],
    category: "hot",
  },
  {
    id: 372058,
    title: "Your Name.",
    overview: "High schoolers Mitsuha and Taki are complete strangers living separate lives until they suddenly switch places.",
    poster_path: "/q719jXXEzOoYaps6babgKnONONX.jpg",
    backdrop_path: null,
    release_date: "2016-08-26",
    vote_average: 8.5,
    genre_ids: [16, 10749, 18],
    runtime: 106,
    genres: ["Animation", "Romance", "Drama"],
    category: "new",
  },
  {
    id: 95479,
    title: "Normal People",
    overview: "Marianne and Connell weave in and out of each other's lives from school days in a small Irish town to university in Dublin.",
    poster_path: "/cE2x7V7H4W4c1aO2P4y3oE4tS7G.jpg",
    backdrop_path: null,
    release_date: "2020-04-26",
    vote_average: 8.2,
    genre_ids: [18, 10749],
    runtime: 30,
    genres: ["Drama", "Romance"],
    category: "tv",
  },
  {
    id: 136315,
    title: "The Bear",
    overview: "A young chef from the fine dining world returns to Chicago to run his family's sandwich shop.",
    poster_path: "/sHFlbKS3WLqMnp9t2ghADIJFnuQ.jpg",
    backdrop_path: null,
    release_date: "2022-06-23",
    vote_average: 8.3,
    genre_ids: [18, 35],
    runtime: 35,
    genres: ["Drama", "Comedy"],
    category: "tv",
  },
];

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
    if (!hasTmdbKey()) {
      const q = data.query.toLowerCase();
      const matched = FALLBACK_CATALOG.filter(
        (m) => m.title.toLowerCase().includes(q) || m.overview.toLowerCase().includes(q),
      );
      return { results: (matched.length > 0 ? matched : FALLBACK_CATALOG).slice(0, 12) };
    }
    const res = await tmdb<{ results: TmdbSearchResult[] }>("/search/movie", {
      query: data.query,
      include_adult: "false",
    });
    return { results: res.results.slice(0, 12) };
  });

export const getTrending = createServerFn({ method: "GET" }).handler(async () => {
  if (!hasTmdbKey()) {
    return { results: FALLBACK_CATALOG.filter((m) => m.category !== "tv") };
  }
  const res = await tmdb<{ results: TmdbSearchResult[] }>("/trending/movie/week");
  return { results: res.results.slice(0, 16) };
});

export const getTopRated = createServerFn({ method: "GET" }).handler(async () => {
  if (!hasTmdbKey()) {
    return {
      results: [...FALLBACK_CATALOG]
        .filter((m) => m.category !== "tv")
        .sort((a, b) => b.vote_average - a.vote_average),
    };
  }
  const res = await tmdb<{ results: TmdbSearchResult[] }>("/movie/top_rated");
  return { results: res.results.slice(0, 16) };
});

export const getNowPlaying = createServerFn({ method: "GET" }).handler(async () => {
  if (!hasTmdbKey()) {
    return { results: FALLBACK_CATALOG.filter((m) => m.category === "new" || m.category === "hot") };
  }
  const res = await tmdb<{ results: TmdbSearchResult[] }>("/movie/now_playing");
  return { results: res.results.slice(0, 16) };
});

export const getPopularTv = createServerFn({ method: "GET" }).handler(async () => {
  if (!hasTmdbKey()) {
    return { results: FALLBACK_CATALOG.filter((m) => m.category === "tv") };
  }
  const res = await tmdb<{ results: TmdbTvRaw[] }>("/trending/tv/week");
  return { results: normalizeTv(res.results).slice(0, 16) };
});

export const getMovieDetails = createServerFn({ method: "POST" })
  .inputValidator((d: { tmdbId: number }) => z.object({ tmdbId: z.number().int().positive() }).parse(d))
  .handler(async ({ data }) => {
    if (!hasTmdbKey()) {
      const m = FALLBACK_CATALOG.find((item) => item.id === data.tmdbId) ?? FALLBACK_CATALOG[0];
      return {
        tmdb_id: data.tmdbId,
        title: m.title,
        overview: m.overview,
        poster_path: m.poster_path,
        backdrop_path: m.backdrop_path,
        release_date: m.release_date || null,
        runtime: m.runtime || null,
        tmdb_rating: m.vote_average,
        genres: m.genres,
      };
    }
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
