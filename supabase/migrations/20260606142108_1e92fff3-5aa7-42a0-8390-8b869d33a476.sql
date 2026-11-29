
-- 1) Invite code on profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS invite_code text UNIQUE;

-- Backfill code for existing first profile if any
UPDATE public.profiles
SET invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
WHERE invite_code IS NULL;

-- 2) Replace handle_new_user to enforce invite-code pairing (cap 2)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  existing_count INT;
  provided_code TEXT;
  partner_exists BOOLEAN;
  new_code TEXT;
BEGIN
  SELECT COUNT(*) INTO existing_count FROM public.profiles;

  IF existing_count = 0 THEN
    -- First user creates the space; auto-generate a sharable invite code
    new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    INSERT INTO public.profiles (user_id, display_name, invite_code)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
      new_code
    );
    RETURN NEW;
  ELSIF existing_count = 1 THEN
    provided_code := upper(COALESCE(NEW.raw_user_meta_data->>'invite_code', ''));
    IF provided_code = '' THEN
      RAISE EXCEPTION 'An invite code is required to join this space.';
    END IF;
    SELECT EXISTS(SELECT 1 FROM public.profiles WHERE invite_code = provided_code)
      INTO partner_exists;
    IF NOT partner_exists THEN
      RAISE EXCEPTION 'Invalid invite code.';
    END IF;
    INSERT INTO public.profiles (user_id, display_name)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
    );
    RETURN NEW;
  ELSE
    RAISE EXCEPTION 'This space is reserved for two people only.';
  END IF;
END;
$$;

-- 3) Push subscription storage
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own push subs"
ON public.push_subscriptions
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 4) Enable realtime on collab tables (safe if already added)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.watchlist;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.movie_nights;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.watch_logs;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.movies;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

ALTER TABLE public.watchlist REPLICA IDENTITY FULL;
ALTER TABLE public.movie_nights REPLICA IDENTITY FULL;
ALTER TABLE public.watch_logs REPLICA IDENTITY FULL;
