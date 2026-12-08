-- Planche préférée d'une session de lecture manga (photo envoyée avec la session)
ALTER TABLE manga_logs ADD COLUMN IF NOT EXISTS panel_url text;
