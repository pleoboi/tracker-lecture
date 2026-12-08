-- Classement des personnages favoris : 1 = le préféré
ALTER TABLE manga_favorite_characters ADD COLUMN IF NOT EXISTS position smallint;

UPDATE manga_favorite_characters f
SET position = r.rn
FROM (
  SELECT id, row_number() OVER (PARTITION BY user_id, anilist_media_id ORDER BY created_at, id) AS rn
  FROM manga_favorite_characters
) r
WHERE f.id = r.id AND f.position IS NULL;

CREATE POLICY "Réorganisation de ses personnages favoris"
  ON manga_favorite_characters FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
