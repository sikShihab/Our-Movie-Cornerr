import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Sign in or join — Our Movie Corner" },
    { name: "description", content: "Sign in or claim your private shared movie space for two." },
    { property: "og:title", content: "Sign in or join — Our Movie Corner" },
    { property: "og:description", content: "Sign in or claim your private shared movie space for two." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"sign_in" | "sign_up">("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "sign_up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/dashboard`,
            data: {
              display_name: displayName || email.split("@")[0],
              invite_code: inviteCode.trim().toUpperCase() || undefined,
            },
          },
        });
        if (error) throw error;
        toast.success("Welcome to your corner ♥");
        navigate({ to: "/dashboard" });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Welcome back ♥");
        navigate({ to: "/dashboard" });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <Link to="/" className="mb-8 flex items-center gap-2">
        <Heart className="h-5 w-5 text-primary fill-primary" />
        <span className="font-display text-lg font-semibold">Our Movie Corner</span>
      </Link>

      <div className="w-full max-w-md glass shadow-card rounded-2xl p-8 animate-fade-up">
        <h1 className="font-display text-3xl font-semibold text-center">
          {mode === "sign_in" ? "Welcome back" : "Claim your seat"}
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {mode === "sign_in"
            ? "Sign in to your shared corner."
            : "Only two seats in this theater."}
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {mode === "sign_up" && (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Your name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex"
                  className="mt-1 w-full rounded-lg bg-input/40 border border-border px-4 py-2.5 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Invite code <span className="text-muted-foreground/60">(leave blank if you're first)</span>
                </label>
                <input
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="6-char code from your partner"
                  maxLength={6}
                  className="mt-1 w-full rounded-lg bg-input/40 border border-border px-4 py-2.5 text-sm outline-none focus:border-primary font-mono tracking-[0.3em] uppercase"
                />
              </div>
            </>
          )}
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg bg-input/40 border border-border px-4 py-2.5 text-sm outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg bg-input/40 border border-border px-4 py-2.5 text-sm outline-none focus:border-primary"
            />
          </div>
          <button
            disabled={loading}
            className="w-full rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground shadow-glow transition hover:opacity-90 disabled:opacity-60"
          >
            {loading ? "..." : mode === "sign_in" ? "Sign in" : "Create my seat"}
          </button>
        </form>

        <button
          onClick={() => setMode(mode === "sign_in" ? "sign_up" : "sign_in")}
          className="mt-6 w-full text-center text-sm text-muted-foreground hover:text-foreground"
        >
          {mode === "sign_in" ? "First time here? Create an account" : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}
