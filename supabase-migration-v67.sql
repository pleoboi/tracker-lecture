-- Migration v67 : réactions (pouce, emoji) sur les messages des groupes, comme dans les conversations à deux.
-- Rien d'existant n'est modifié : une nouvelle table et ses règles d'accès.

create table if not exists public.chat_group_message_reactions (
  message_id bigint not null references public.chat_group_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists idx_chat_group_message_reactions_user on public.chat_group_message_reactions(user_id);

alter table public.chat_group_message_reactions enable row level security;

-- Seuls les membres du groupe voient les réactions et peuvent réagir, chacun en son nom
create policy "chat_group_reactions_select" on public.chat_group_message_reactions for select to authenticated
  using (exists (select 1 from public.chat_group_messages m where m.id = message_id and public.is_chat_group_member(m.group_id)));
create policy "chat_group_reactions_insert" on public.chat_group_message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.chat_group_messages m where m.id = message_id and public.is_chat_group_member(m.group_id)));
create policy "chat_group_reactions_update" on public.chat_group_message_reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.chat_group_messages m where m.id = message_id and public.is_chat_group_member(m.group_id)));
create policy "chat_group_reactions_delete" on public.chat_group_message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.chat_group_message_reactions from anon, authenticated;
grant select, insert, update, delete on public.chat_group_message_reactions to authenticated;
