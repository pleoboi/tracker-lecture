-- v60 : journaux de lecture « estimés » (pages étalées sur plusieurs jours quand quelqu'un enregistre d'un coup)
alter table public.reading_logs add column if not exists estimated boolean not null default false;
