import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { Heart, Film, Calendar, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Our Movie Corner — Just for two" },
      { name: "description", content: "A private movie companion built for two. Plan, watch, rate, and remember together." },
      { property: "og:title", content: "Our Movie Corner — Just for two" },
      { property: "og:description", content: "A private movie companion built for two. Plan, watch, rate, and remember together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/dashboard" });
  },
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="container mx-auto flex items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <Heart className="h-5 w-5 text-primary fill-primary" />
          <span className="font-display text-lg font-semibold">Our Movie Corner</span>
        </div>
        <Link
          to="/auth"
          className="rounded-full glass px-5 py-2 text-sm font-medium hover:bg-primary/10 transition"
        >
          Sign in
        </Link>
      </header>

      <main className="container mx-auto px-6">
        <section className="relative mx-auto max-w-3xl py-20 text-center md:py-32 animate-fade-up">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-muted-foreground">
            <Sparkles className="h-3 w-3 text-primary" />
            Made for two
          </div>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] md:text-7xl">
            Your private little
            <span className="gradient-text"> movie corner</span>.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            Plan movie nights, build a shared watchlist, rate every film, and keep the
            memories of every story you watch together.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/auth"
              className="rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground shadow-glow transition hover:scale-[1.02]"
            >
              Open your corner
            </Link>
          </div>
        </section>

        <section className="mx-auto grid max-w-5xl gap-4 pb-24 md:grid-cols-3">
          {[
            { icon: Film, title: "Shared watchlist", body: "Both of you add. TMDB pulls the rest — posters, genres, runtime." },
            { icon: Calendar, title: "Movie nights", body: "Pick a date, pick a film, leave notes for the future you." },
            { icon: Heart, title: "His & her ratings", body: "Rate independently from 1–10. We average it just for the two of you." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="glass shadow-card rounded-2xl p-6 animate-fade-up">
              <Icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
