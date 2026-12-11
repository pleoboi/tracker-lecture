-- v59 : retours des membres (bugs, idées, remarques). Écrit uniquement par le serveur (clé service),
-- donc RLS activé sans aucune politique : personne ne lit ni n'écrit depuis le navigateur.
create table if not exists public.user_feedback (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'retour',
  message text not null,
  page text,
  user_agent text,
  images text[] not null default '{}',
  status text not null default 'new',
  created_at timestamptz not null default now()
);
alter table public.user_feedback enable row level security;
create index if not exists user_feedback_user_idx on public.user_feedback (user_id, created_at desc);
