export const TMDB_IMG = (path: string | null, size: "w200" | "w342" | "w500" | "original" = "w342") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

export const PRIORITY_LABELS = {
  must_watch: "Must Watch",
  watch_soon: "Watch Soon",
  maybe_later: "Maybe Later",
} as const;

export type Priority = keyof typeof PRIORITY_LABELS;
