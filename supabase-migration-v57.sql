-- v57 : bibliothèque papier — livres possédés / prêtés, tomes de manga possédés
alter table public.books  add column if not exists owned_physical boolean not null default false;
alter table public.books  add column if not exists lent_to text;
alter table public.books  add column if not exists lent_at date;
alter table public.mangas add column if not exists owned_volumes integer[] not null default '{}';
