-- Commentaires sur les avis (critiques) des membres, rattachés au livre par sa clé (même clé que les citations)
CREATE TABLE IF NOT EXISTS review_comments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_key         text NOT NULL,
  reviewer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content          text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 600),
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_review_comments_book ON review_comments (book_key, reviewer_user_id, created_at);

ALTER TABLE review_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lecture review_comments pour membres authentifiés"
  ON review_comments FOR SELECT TO authenticated USING (true);

CREATE POLICY "Insertion de son commentaire"
  ON review_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Suppression de son commentaire ou sous son avis"
  ON review_comments FOR DELETE TO authenticated USING (auth.uid() = user_id OR auth.uid() = reviewer_user_id);
