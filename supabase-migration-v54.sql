-- Cache en base des notes externes (AniList / MyAnimeList) : affichage instantané, rafraîchi au plus une fois par semaine
CREATE TABLE IF NOT EXISTS manga_scores_cache (
  anilist_id integer PRIMARY KEY,
  anilist_score integer,
  anilist_popularity integer,
  mal_score numeric,
  mal_votes integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE manga_scores_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture des notes en cache" ON manga_scores_cache FOR SELECT TO authenticated USING (true);
-- Écriture : uniquement par le serveur (clé de service), aucune règle d'insertion pour les membres.
