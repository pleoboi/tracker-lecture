-- Classement des personnages favoris sur le profil (tous mangas confondus) : 1 = le préféré
ALTER TABLE manga_favorite_characters ADD COLUMN IF NOT EXISTS profile_position integer;
