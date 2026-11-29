
-- Notification preferences
CREATE TABLE public.notification_prefs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  in_app_add boolean NOT NULL DEFAULT true,
  in_app_watched boolean NOT NULL DEFAULT true,
  in_app_night boolean NOT NULL DEFAULT true,
  push_add boolean NOT NULL DEFAULT true,
  push_watched boolean NOT NULL DEFAULT true,
  push_night boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_prefs TO authenticated;
GRANT ALL ON public.notification_prefs TO service_role;

ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own prefs" ON public.notification_prefs
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Service role reads partner prefs from server fn (already has ALL)

CREATE TRIGGER trg_notif_prefs_updated
  BEFORE UPDATE ON public.notification_prefs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Auto-create prefs row for new users
CREATE OR REPLACE FUNCTION public.handle_new_user_prefs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notification_prefs(user_id) VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_create_notif_prefs
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_prefs();

-- Backfill for existing users
INSERT INTO public.notification_prefs(user_id)
  SELECT id FROM auth.users
  ON CONFLICT (user_id) DO NOTHING;
