-- Migration v62 : « j'aime » sur les listes publiques des membres (façon Letterboxd).
-- Une personne peut aimer une liste publique d'un autre membre pour la retrouver dans « Mes listes aimées ».

CREATE TABLE IF NOT EXISTS book_list_likes (
  list_id    uuid NOT NULL REFERENCES book_lists(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY (list_id, user_id)
);
ALTER TABLE book_list_likes ENABLE ROW LEVEL SECURITY;

-- Tout membre connecté voit les « j'aime » (pour les compteurs), mais seulement ceux des listes qu'il a le droit de voir.
CREATE POLICY "list_likes_select" ON book_list_likes FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM book_lists bl WHERE bl.id = list_id AND (bl.is_public = true OR bl.user_id = auth.uid()))
);
-- On n'aime que les listes publiques des autres, et uniquement en son nom.
CREATE POLICY "list_likes_insert" ON book_list_likes FOR INSERT TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM book_lists bl WHERE bl.id = list_id AND bl.is_public = true AND bl.user_id <> auth.uid())
);
CREATE POLICY "list_likes_delete" ON book_list_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_list_likes_user ON book_list_likes(user_id, created_at DESC);
