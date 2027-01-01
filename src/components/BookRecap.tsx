"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { daysBetween } from "../lib/spreadPages";
import RatingEvolutionChart from "./RatingEvolutionChart";
import Lightbox from "./Lightbox";

type Log = { id: number; date: string; pages_read: number | null; end_page: number | null; estimated: boolean | null; session_notes: string | null; session_photo_url: string | null };
type Rating = { page_at: number; rating: number; logged_at: string };
type Quote = { id: number; body: string; page: number | null; created_at: string };
type Day = { date: string; pages: number; end: number; ratings: number[]; notes: string[]; photos: string[]; quotes: Quote[] };
type Recap = { days: Day[]; ratings: { page_at: number; rating: number }[]; sessions: number; readDays: number; span: number; perDay: number | null; best: { date: string; pages: number } | null };

const SHOWN = 3;
const dec = (n: number) => n.toFixed(1).replace(".", ",");
const local = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const dayText = (iso: string) => local(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long" });
const shortText = (iso: string) => local(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const localDay = (ts: string) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;

/** Résumé d'une lecture : chiffres, notes de passage et journal, jour par jour. */
export function buildRecap(logs: Log[], ratings: Rating[], quotes: Quote[]): Recap {
  const days = new Map<string, Day>();
  const at = (date: string) => {
    let d = days.get(date);
    if (!d) days.set(date, (d = { date, pages: 0, end: 0, ratings: [], notes: [], photos: [], quotes: [] }));
    return d;
  };
  const real = new Map<string, number>(); // sans les pages réparties d'office (fin de livre notée d'un coup)
  for (const l of logs) {
    const d = at(l.date);
    d.pages += l.pages_read ?? 0;
    d.end = Math.max(d.end, l.end_page ?? 0);
    if (l.session_notes) d.notes.push(l.session_notes);
    if (l.session_photo_url) d.photos.push(l.session_photo_url);
    if (!l.estimated && (l.pages_read ?? 0) > 0) real.set(l.date, (real.get(l.date) ?? 0) + l.pages_read!);
  }
  // Une note de passage appartient à la séance qui s'est arrêtée à la même page
  for (const r of ratings) at(logs.find((l) => l.end_page === r.page_at)?.date ?? localDay(r.logged_at)).ratings.push(r.rating);
  for (const q of quotes) at(localDay(q.created_at)).quotes.push(q);

  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const top = [...real].sort((a, b) => b[1] - a[1])[0];
  const read = list.filter((d) => d.pages > 0);
  return {
    days: list.filter((d) => d.ratings.length || d.notes.length || d.photos.length || d.quotes.length),
    ratings: ratings.map(({ page_at, rating }) => ({ page_at, rating })),
    sessions: logs.filter((l) => (l.pages_read ?? 0) > 0).length,
    readDays: read.length,
    span: read.length ? daysBetween(read[0].date, read[read.length - 1].date).length : 0,
    // Sans séance notée au fil de l'eau, ces chiffres ne voudraient rien dire
    perDay: real.size ? Math.round([...real.values()].reduce((s, x) => s + x, 0) / real.size) : null,
    best: top && real.size > 1 ? { date: top[0], pages: top[1] } : null,
  };
}

export default function BookRecap({ bookId, userId, pages, startedOn }: { bookId: number; userId: string; pages: number; startedOn: string | null }) {
  const [recap, setRecap] = useState<Recap | null>(null);
  const [all, setAll] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    (async () => {
      const [l, r, q, past] = await Promise.all([
        supabase.from("reading_logs").select("id, date, pages_read, end_page, estimated, session_notes, session_photo_url").eq("book_id", bookId).eq("user_id", userId).order("date").order("id"),
        supabase.from("book_ratings_history").select("page_at, rating, logged_at").eq("book_id", bookId).eq("user_id", userId).not("page_at", "is", null).order("page_at"),
        supabase.from("book_quotes").select("id, body, page, created_at").eq("book_id", bookId).eq("user_id", userId).order("created_at"),
        supabase.from("book_read_sessions").select("id").eq("book_id", bookId).eq("user_id", userId).limit(1),
      ]);
      if (off || l.error) return;
      // Relecture : on ne raconte que la lecture qui vient de se terminer
      const from = past.data?.length && startedOn ? startedOn : "";
      setRecap(buildRecap(
        ((l.data ?? []) as Log[]).filter((x) => x.date >= from),
        ((r.data ?? []) as Rating[]).map((x) => ({ ...x, rating: Number(x.rating) })).filter((x) => localDay(x.logged_at) >= from),
        ((q.data ?? []) as Quote[]).filter((x) => localDay(x.created_at) >= from),
      ));
    })();
    return () => { off = true; };
  }, [bookId, userId, startedOn]);

  if (!recap) return null;
  const tiles: [string, string][] = recap.perDay == null ? [] : [
    [`${recap.perDay} pages`, "par jour de lecture"],
    [`${recap.readDays} jour${recap.readDays > 1 ? "s" : ""}`, recap.span > recap.readDays ? `de lecture sur ${recap.span}` : "de lecture"],
    ...(recap.best ? [[`${recap.best.pages} pages`, `ton record, le ${shortText(recap.best.date)}`] as [string, string]] : []),
    [`${recap.sessions} séance${recap.sessions > 1 ? "s" : ""}`, `${Math.round(pages / Math.max(1, recap.sessions))} pages en moyenne`],
  ];
  const curve = recap.ratings.length > 1;
  if (!tiles.length && !curve && !recap.days.length) return null;
  const shown = all ? recap.days : recap.days.slice(0, SHOWN);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-line" />
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">Ta lecture</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      {tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {tiles.map(([big, small], i) => (
            <div key={small} className={`rounded-2xl border border-line bg-card px-4 py-3 ${tiles.length % 2 && i === tiles.length - 1 ? "col-span-2" : ""}`}>
              <p className="font-serif text-[18px] font-black leading-tight text-ink">{big}</p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{small}</p>
            </div>
          ))}
        </div>
      )}

      {curve && (
        <div className="rounded-2xl border border-line bg-card px-4 pb-1 pt-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[13px] font-bold text-ink">Tes notes au fil du livre</p>
            <p className="shrink-0 text-[11.5px] text-muted">Moyenne <b className="text-violet-deep">{dec(mean(recap.ratings.map((r) => r.rating)))}</b></p>
          </div>
          <RatingEvolutionChart history={recap.ratings} currentProgress={pages} title="" />
        </div>
      )}

      {recap.days.length > 0 && (
        <div>
          <p className="mb-3 text-[13px] font-bold text-ink">Ton journal de lecture</p>
          <ol className="flex flex-col">
            {shown.map((d, i) => (
              <li key={d.date} className="relative pb-4 pl-6 last:pb-0">
                {(i < shown.length - 1 || shown.length < recap.days.length) && <span aria-hidden className="absolute bottom-0 left-[5px] top-3 w-0.5 bg-violet/25" />}
                <span aria-hidden className="absolute left-0 top-[5px] h-3 w-3 rounded-full border-2 border-violet bg-paper" />
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink first-letter:uppercase">{dayText(d.date)}</p>
                  {d.ratings.length > 0 && <p className="shrink-0 text-[12.5px] font-bold text-gold">★ {dec(mean(d.ratings))}</p>}
                </div>
                {d.pages > 0 && <p className="text-[11.5px] text-muted">{d.pages} page{d.pages > 1 ? "s" : ""}, jusqu&apos;à la page {d.end}</p>}
                {d.notes.map((n, k) => n.startsWith("<")
                  ? <div key={k} className="prose-review mt-2 rounded-xl bg-violet-soft px-3 py-2 font-serif text-[13px] leading-relaxed text-ink" dangerouslySetInnerHTML={{ __html: n }} />
                  : <p key={k} className="mt-2 whitespace-pre-line rounded-xl bg-violet-soft px-3 py-2 font-serif text-[13px] leading-relaxed text-ink">{n}</p>)}
                {d.quotes.map((q) => (
                  <p key={q.id} className="mt-2 line-clamp-4 border-l-2 border-violet pl-3 font-serif text-[13px] italic leading-relaxed text-ink-2">{q.body}</p>
                ))}
                {d.photos.map((u) => (
                  <button key={u} type="button" onClick={() => setPhoto(u)} aria-label="Agrandir la photo" className="mt-2 block w-full overflow-hidden rounded-xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" className="h-36 w-full object-cover" />
                  </button>
                ))}
              </li>
            ))}
          </ol>
          {recap.days.length > SHOWN && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 w-full rounded-full border border-line bg-card py-2 text-[12.5px] font-semibold text-violet-deep transition-transform duration-[140ms] active:scale-[0.98]">
              {all ? "Réduire" : `Voir les ${recap.days.length} jours`}
            </button>
          )}
        </div>
      )}
      <Lightbox src={photo} onClose={() => setPhoto(null)} />
    </section>
  );
}
