-- Migration v64 : petits groupes de discussion entre amis (3 à 5 personnes) dans la messagerie.
-- Rien d'existant n'est modifié : trois nouvelles tables et leurs règles d'accès.

create table if not exists public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  name text check (name is null or char_length(name) between 1 and 40),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_group_members (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists idx_chat_group_members_user on public.chat_group_members(user_id);

create table if not exists public.chat_group_messages (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists idx_chat_group_messages_group on public.chat_group_messages(group_id, created_at desc);

-- « Suis-je dans ce groupe ? » (fonction à part : une règle qui relit sa propre table tournerait en boucle)
create or replace function public.is_chat_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_group_members m where m.group_id = gid and m.user_id = auth.uid());
$$;
revoke all on function public.is_chat_group_member(uuid) from public, anon;
grant execute on function public.is_chat_group_member(uuid) to authenticated;

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_group_messages enable row level security;

-- Seuls les membres voient le groupe, ses membres et ses messages
create policy "chat_groups_select" on public.chat_groups for select to authenticated using (public.is_chat_group_member(id));
create policy "chat_group_members_select" on public.chat_group_members for select to authenticated using (public.is_chat_group_member(group_id));
create policy "chat_group_messages_select" on public.chat_group_messages for select to authenticated using (public.is_chat_group_member(group_id));
-- On écrit en son nom, dans ses groupes
create policy "chat_group_messages_insert" on public.chat_group_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_chat_group_member(group_id));
-- Quitter un groupe, et noter jusqu'où on a lu (seule colonne modifiable)
create policy "chat_group_members_leave" on public.chat_group_members for delete to authenticated using (user_id = auth.uid());
create policy "chat_group_members_read" on public.chat_group_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.chat_groups, public.chat_group_members, public.chat_group_messages from anon, authenticated;
grant select on public.chat_groups to authenticated;
grant select, delete on public.chat_group_members to authenticated;
grant update (last_read_at) on public.chat_group_members to authenticated;
grant select on public.chat_group_messages to authenticated;
grant insert (group_id, sender_id, body) on public.chat_group_messages to authenticated;

-- Création : 3 à 5 personnes, uniquement avec des membres qu'on suit ou qui nous suivent
create or replace function public.create_chat_group(group_name text, member_ids uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  others uuid[];
  gid uuid;
begin
  if me is null then raise exception 'Connexion requise'; end if;
  select array_agg(distinct x) into others from unnest(member_ids) as x where x is not null and x <> me;
  if coalesce(array_length(others, 1), 0) not between 2 and 4 then
    raise exception 'Un groupe compte de 3 à 5 personnes';
  end if;
  if exists (
    select 1 from unnest(others) as o where not exists (
      select 1 from public.user_follows f
      where (f.follower_id = me and f.following_id = o) or (f.follower_id = o and f.following_id = me))
  ) then
    raise exception 'On ne peut ajouter que ses abonnements et abonnés';
  end if;
  insert into public.chat_groups (name, created_by) values (left(nullif(btrim(group_name), ''), 40), me) returning id into gid;
  insert into public.chat_group_members (group_id, user_id) select gid, u from unnest(others || me) as u;
  return gid;
end $$;
revoke all on function public.create_chat_group(text, uuid[]) from public, anon;
grant execute on function public.create_chat_group(text, uuid[]) to authenticated;

-- Le dernier membre est parti : le groupe et ses messages disparaissent
create or replace function public.drop_empty_chat_group()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.chat_groups g where g.id = old.group_id
    and not exists (select 1 from public.chat_group_members m where m.group_id = old.group_id);
  return null;
end $$;
revoke all on function public.drop_empty_chat_group() from public, anon, authenticated;
drop trigger if exists trg_drop_empty_chat_group on public.chat_group_members;
create trigger trg_drop_empty_chat_group after delete on public.chat_group_members
  for each row execute function public.drop_empty_chat_group();

-- Messages reçus en direct
do $$ begin
  alter publication supabase_realtime add table public.chat_group_messages;
exception when duplicate_object then null; end $$;
