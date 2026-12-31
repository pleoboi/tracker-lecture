-- Migration v65 : fuseau horaire de l'appareil, pour envoyer une notification à la bonne heure locale.
alter table public.user_push_subscriptions add column if not exists timezone text;
