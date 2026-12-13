-- v61 : fiches auteurs gardées en base (bio, photo copiée chez nous, faits, bibliographie)
-- Écriture uniquement par le serveur (clé service) ; lecture pour tous les membres connectés.
create table if not exists public.authors (
  key text primary key,                 -- nom normalisé (minuscules, sans accents)
  name text not null,
  description text,
  bio text,
  photo_url text,
  facts jsonb not null default '{}'::jsonb,
  works jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now()
);

alter table public.authors enable row level security;

drop policy if exists "authors lisibles" on public.authors;
create policy "authors lisibles" on public.authors for select to authenticated using (true);
