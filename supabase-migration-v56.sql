-- Sagas : nom de la série et numéro du tome (ex. Harry Potter, tome 1)
alter table public.books add column if not exists series text;
alter table public.books add column if not exists series_number numeric;
