-- v58 : support de lecture d'un livre (papier, liseuse, application, audio, autre)
alter table public.books add column if not exists read_format text;
