
-- 1. PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Partner',
  avatar_url TEXT,
  accent_color TEXT DEFAULT 'rose',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- All authenticated users (the two partners) can see both profiles
CREATE POLICY "Authed users can view all profiles" ON public.profiles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);

-- 2. MOVIES (shared catalog)
CREATE TABLE public.movies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id INTEGER NOT NULL UNIQUE,
  title TEXT NOT NULL,
  overview TEXT,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date DATE,
  runtime INTEGER,
  genres TEXT[] DEFAULT '{}',
  tmdb_rating NUMERIC(3,1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.movies TO authenticated;
GRANT ALL ON public.movies TO service_role;

ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authed users can view movies" ON public.movies
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed users can insert movies" ON public.movies
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authed users can update movies" ON public.movies
  FOR UPDATE TO authenticated USING (true);

-- 3. WATCHLIST
CREATE TYPE public.priority_level AS ENUM ('must_watch', 'watch_soon', 'maybe_later');

CREATE TABLE public.watchlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id UUID NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  added_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  priority public.priority_level NOT NULL DEFAULT 'watch_soon',
  watched BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (movie_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.watchlist TO authenticated;
GRANT ALL ON public.watchlist TO service_role;

ALTER TABLE public.watchlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authed users can view watchlist" ON public.watchlist
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed users can add to watchlist" ON public.watchlist
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = added_by);
CREATE POLICY "Authed users can update watchlist" ON public.watchlist
  FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authed users can delete watchlist" ON public.watchlist
  FOR DELETE TO authenticated USING (true);

-- 4. RATINGS
CREATE TABLE public.ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id UUID NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 10),
  review TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (movie_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ratings TO authenticated;
GRANT ALL ON public.ratings TO service_role;

ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authed users can view ratings" ON public.ratings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own ratings" ON public.ratings
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own ratings" ON public.ratings
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users delete own ratings" ON public.ratings
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 5. MOVIE NIGHTS
CREATE TABLE public.movie_nights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheduled_for TIMESTAMPTZ NOT NULL,
  movie_id UUID REFERENCES public.movies(id) ON DELETE SET NULL,
  notes TEXT,
  completed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.movie_nights TO authenticated;
GRANT ALL ON public.movie_nights TO service_role;

ALTER TABLE public.movie_nights ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authed users can view nights" ON public.movie_nights
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed users can create nights" ON public.movie_nights
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Authed users can update nights" ON public.movie_nights
  FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authed users can delete nights" ON public.movie_nights
  FOR DELETE TO authenticated USING (true);

-- 6. WATCH LOGS (memories)
CREATE TYPE public.watch_mode AS ENUM ('together', 'separately');

CREATE TABLE public.watch_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id UUID NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  watched_on DATE NOT NULL DEFAULT CURRENT_DATE,
  location TEXT,
  mode public.watch_mode NOT NULL DEFAULT 'together',
  memory TEXT,
  logged_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.watch_logs TO authenticated;
GRANT ALL ON public.watch_logs TO service_role;

ALTER TABLE public.watch_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authed users can view logs" ON public.watch_logs
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authed users can add logs" ON public.watch_logs
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = logged_by);
CREATE POLICY "Authed users can update own logs" ON public.watch_logs
  FOR UPDATE TO authenticated USING (auth.uid() = logged_by);
CREATE POLICY "Authed users can delete own logs" ON public.watch_logs
  FOR DELETE TO authenticated USING (auth.uid() = logged_by);

-- TIMESTAMP TRIGGER
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_watchlist_updated BEFORE UPDATE ON public.watchlist
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ratings_updated BEFORE UPDATE ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_nights_updated BEFORE UPDATE ON public.movie_nights
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- AUTO-PROFILE + 2-USER CAP
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing_count INT;
BEGIN
  SELECT COUNT(*) INTO existing_count FROM public.profiles;
  IF existing_count >= 2 THEN
    RAISE EXCEPTION 'This space is reserved for two people only.';
  END IF;
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
