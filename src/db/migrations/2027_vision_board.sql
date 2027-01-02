-- Idempotent, non-destructive schema migration for the 2027 Vision Board.
-- Matches src/db/schema.ts and cloud_sql_development_database exactly.
-- Safe to run multiple times: preserves all existing rows and user data.

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS show_vision_board_on_login boolean NOT NULL DEFAULT true;

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS vision_board_animations boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.vision_boards (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  year integer NOT NULL,
  title text NOT NULL DEFAULT '2027 — The year I become her.',
  main_affirmation text NOT NULL DEFAULT 'Dream boldly. Live fully. Become intentionally.',
  supporting_message text NOT NULL DEFAULT 'A year of financial independence, strength, adventure, creativity and meaningful connections.',
  hero_intention text NOT NULL DEFAULT '',
  layout_mode text NOT NULL DEFAULT 'editorial',
  hero_images jsonb NOT NULL DEFAULT '[]'::jsonb,
  affirmations jsonb NOT NULL DEFAULT '[]'::jsonb,
  categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  goals jsonb NOT NULL DEFAULT '[]'::jsonb,
  destinations jsonb NOT NULL DEFAULT '[]'::jsonb,
  journal_prompts jsonb NOT NULL DEFAULT '[]'::jsonb,
  hide_private_health_details boolean NOT NULL DEFAULT true,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS vision_boards_user_year_uq
  ON public.vision_boards (user_id, year);

CREATE TABLE IF NOT EXISTS public.vision_board_media (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  mime_type text NOT NULL,
  data_base64 text NOT NULL,
  filename text NOT NULL DEFAULT 'image',
  size_bytes integer NOT NULL DEFAULT 0,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vision_board_media_user_idx
  ON public.vision_board_media (user_id);

-- Ensure the application runtime role has full CRUD access to Vision Board tables.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_studio_app_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE
      ON TABLE public.vision_boards, public.vision_board_media
      TO ai_studio_app_user;
  END IF;
END $$;
