-- v48 : bannière de profil, et photo + bannière propres au côté manga.
-- Les colonnes manga sont facultatives : sans valeur, le profil manga reprend
-- la photo et la bannière du côté livres.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS banner_url text,
  ADD COLUMN IF NOT EXISTS manga_avatar_url text,
  ADD COLUMN IF NOT EXISTS manga_banner_url text;
