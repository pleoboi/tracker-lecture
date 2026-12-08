-- Personnages favoris des mangas (choisis dans la liste AniList, jusqu'à 5 par manga et par membre)
CREATE TABLE IF NOT EXISTS manga_favorite_characters (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manga_id         bigint REFERENCES mangas(id) ON DELETE CASCADE,
  anilist_media_id integer NOT NULL,
  manga_title      text NOT NULL,
  character_id     integer NOT NULL,
  name             text NOT NULL,
  image_url        text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, anilist_media_id, character_id)
);

CREATE INDEX IF NOT EXISTS idx_mfc_user  ON manga_favorite_characters (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mfc_media ON manga_favorite_characters (anilist_media_id, character_id);

ALTER TABLE manga_favorite_characters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lecture des personnages favoris par les membres"
  ON manga_favorite_characters FOR SELECT TO authenticated USING (true);

CREATE POLICY "Ajout de ses personnages favoris"
  ON manga_favorite_characters FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Retrait de ses personnages favoris"
  ON manga_favorite_characters FOR DELETE TO authenticated USING (auth.uid() = user_id);
