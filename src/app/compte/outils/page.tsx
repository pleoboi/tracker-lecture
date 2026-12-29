"use client";

import { useState, useEffect, useRef } from "react";
import { canonicalBooks } from "@/lib/canonicalBook";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";
import { adminFetch } from "../../../lib/adminFetch";
import { useAuth } from "../../../lib/auth-context";
import type { Book } from "../../../lib/types";
import { Button } from "../../../components/ui";
import ReferralSection from "../../../components/ReferralSection";
import { fetchOpenLibraryCover, isFrench } from "../../../lib/googleBooks";
import { buildCommunityIndex, type PoolBook } from "../../../lib/bookMatch";
import { normalizeGenres } from "../../../lib/genres";
import { parseSeries } from "../../../lib/series";
import { knownBook } from "../../../lib/knownSeries";
import { userUniverses } from "../../../lib/universes";
import { MANGA_SHELF_RE, matchManga, importMangaSeries, type MangaRow, type MangaImportResult } from "../../../lib/mangaImport";
import type { AniListResult } from "../../../lib/manga";
import { isAdminUser } from "../../../lib/admins";

// ── CSV Goodreads parser ────────────────────────────────────────────────────

/** Lit tout le CSV en enregistrements : un avis peut contenir des retours à la ligne entre guillemets. */
function parseCSVRecords(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQ && text[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (c === "," && !inQ) {
      row.push(cur); cur = "";
    } else if ((c === "\n" || c === "\r") && !inQ) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((x) => x.trim())) records.push(row);
      row = [];
    } else { cur += c; }
  }
  row.push(cur);
  if (row.some((x) => x.trim())) records.push(row);
  return records;
}

/** Avis Goodreads : les retours à la ligne sont exportés en <br/>, on les remet en vrais retours. */
function cleanReview(s: string): string | null {
  const t = s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t || null;
}

function parseGRDate(s: string): string | null {
  if (!s) return null;
  const m = s.match(/(\d{4})\/(\d{2})\/(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

interface GRRow {
  title: string;
  author: string;
  isbn13: string | null;
  pages: number;
  rating: number;
  status: string;
  date_read: string | null;
  date_started: string | null;
  notes: string | null;
  // Enriched from Google Books
  cover_url?: string | null;
  summary?: string | null;
  published_year?: number | null;
  genre?: string | null;
  /** Titre, saga et tome fixés par la liste des sagas connues : la recherche web n'y touche pas. */
  known?: boolean;
  /** Étagères Goodreads (CSV) : sert à reconnaître les mangas. */
  shelves?: string;
  /** Titre d'origine (anglais) : c'est lui qu'on cherche sur le web, même si le titre français est déjà connu. */
  rawTitle?: string;
  series?: string | null;
  series_number?: number | null;
}

function parseGoodreadsCSV(text: string): GRRow[] {
  const clean = text.replace(/^﻿/, "");
  const records = parseCSVRecords(clean);
  if (records.length < 2) return [];
  const headers = records[0].map((h) => h.trim().toLowerCase());
  const idx = {
    title: headers.indexOf("title"),
    author: headers.indexOf("author"),
    pages: headers.indexOf("number of pages"),
    rating: headers.indexOf("my rating"),
    shelf: headers.indexOf("exclusive shelf"),
    shelves: headers.indexOf("bookshelves"),
    dateRead: headers.indexOf("date read"),
    dateAdded: headers.indexOf("date added"),
    review: headers.indexOf("my review"),
    isbn: headers.indexOf("isbn"),
    isbn13: headers.indexOf("isbn13"),
    origYear: headers.indexOf("original publication year"),
    year: headers.indexOf("year published"),
  };
  if (idx.title === -1) return [];

  const rows: GRRow[] = [];
  for (let i = 1; i < records.length; i++) {
    const cols = records[i];
    const shelf = idx.shelf >= 0 ? (cols[idx.shelf] || "").trim() : "";
    const title = (cols[idx.title] || "").trim();
    if (!title) continue;
    const statusMap: Record<string, string> = {
      read: "completed",
      "currently-reading": "reading",
      "to-read": "to-read",
    };
    // Goodreads exporte les ISBN sous la forme ="9782070417858" — on strip les non-chiffres
    const rawIsbn = (
      (idx.isbn13 >= 0 ? cols[idx.isbn13] : "") ||
      (idx.isbn >= 0 ? cols[idx.isbn] : "") ||
      ""
    ).replace(/[^0-9]/g, "");
    const isbn13 = rawIsbn.length >= 10 ? rawIsbn.slice(-13) : null;

    rows.push({
      title,
      author: (cols[idx.author] || "").trim(),
      isbn13,
      pages: Math.max(0, parseInt(cols[idx.pages] || "0", 10) || 0),
      rating: Math.max(0, Math.min(5, parseInt(cols[idx.rating] || "0", 10) || 0)),
      status: statusMap[shelf] ?? "reading",
      shelves: idx.shelves >= 0 ? (cols[idx.shelves] || "") : undefined,
      date_read: idx.dateRead >= 0 ? parseGRDate(cols[idx.dateRead]) : null,
      date_started: idx.dateAdded >= 0 ? parseGRDate(cols[idx.dateAdded]) : null,
      notes: idx.review >= 0 ? cleanReview(cols[idx.review] || "") : null,
      // Goodreads fournit l'année de première parution : on la garde plutôt que celle d'une réédition
      published_year:
        (idx.origYear >= 0 ? parseInt(cols[idx.origYear] || "", 10) : NaN) ||
        (idx.year >= 0 ? parseInt(cols[idx.year] || "", 10) : NaN) ||
        null,
    });
  }
  return rows;
}

// ── Helpers import ───────────────────────────────────────────────────────────

/** Dice coefficient sur les mots significatifs (>2 car). Retourne 0–1. */
function titleSimilarity(a: string, b: string): number {
  const norm = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
  const wa = norm(a).split(" ").filter((w) => w.length > 2);
  const wb = new Set(norm(b).split(" ").filter((w) => w.length > 2));
  if (!wa.length || !wb.size) return a.toLowerCase() === b.toLowerCase() ? 1 : 0;
  const common = wa.filter((w) => wb.has(w)).length;
  return (2 * common) / (wa.length + wb.size);
}

// ── Goodreads Import Component ──────────────────────────────────────────────

function GoodreadsImport({ userId, onDone }: { userId: string; onDone: () => void }) {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"auto" | "csv">("auto");
  const [goodreadsUrl, setGoodreadsUrl] = useState("");
  const [fetchingRss, setFetchingRss] = useState(false);
  const [preview, setPreview] = useState<GRRow[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [phase, setPhase] = useState<"manga" | "enrich" | "retry" | "insert" | "covers" | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ inserted: number; skipped: number; failed: string[]; incomplete: number; toRead: number; completed: number; reading: number; manga: MangaImportResult } | null>(null);
  const [includeToRead, setIncludeToRead] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleAutoFetch = async () => {
    if (!goodreadsUrl.trim()) return;
    setFetchingRss(true);
    setError(null);
    try {
      const res = await fetch("/api/goodreads/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: goodreadsUrl.trim() }),
      });
      const data = await res.json() as { error?: string; books?: GRRow[]; count?: number };
      if (data.error) { setError(data.error); return; }
      if (!data.books?.length) {
        setError("Aucun livre trouvé. Vérifiez que votre profil Goodreads est public.");
        return;
      }
      setPreview(data.books);
    } catch {
      setError("Connexion à Goodreads impossible. Vérifiez l'URL et réessayez.");
    } finally {
      setFetchingRss(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".csv")) {
      setError("Sélectionne un fichier .csv exporté depuis Goodreads.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const rows = parseGoodreadsCSV(ev.target?.result as string);
        if (rows.length === 0) {
          setError("Fichier non reconnu. Exporte ton historique depuis Goodreads : Mon profil → Importer/Exporter.");
          return;
        }
        setPreview(rows);
        setError(null);
      } catch {
        setError("Impossible de lire ce fichier CSV.");
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const handleImport = async () => {
    if (!preview) return;
    setImporting(true);
    window.onbeforeunload = () => "Import en cours";

    // ── Phase 1 : déduplication (ISBN13 → œuvre Open Library → similarité titre) ─
    // Étagère « à lire » facultative, et un livre présent deux fois dans le fichier n'est gardé qu'une fois
    {
      const seen = new Set<string>();
      const kept = preview.filter((r) => {
        if (!includeToRead && r.status === "to-read") return false;
        const k = (r.isbn13 ?? "") + "|" + r.title.toLowerCase().replace(/[^a-z0-9]+/g, "") + "|" + (r.author || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
        const k2 = r.title.toLowerCase().replace(/[^a-z0-9]+/g, "") + "|" + (r.author || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
        if (seen.has(k) || seen.has(k2)) return false;
        seen.add(k); seen.add(k2);
        return true;
      });
      preview.length = 0;
      preview.push(...kept);
    }

    // Saga et tome : « Titre (Saga, #2) » devient le titre propre + la saga + le numéro de tome
    preview.forEach((r, i) => {
      const sr = parseSeries(r.title);
      const kb = knownBook(sr.title);
      preview[i] = kb
        ? { ...r, title: kb.title, rawTitle: sr.title, series: kb.series ?? sr.series, series_number: kb.number ?? sr.number, known: true }
        : { ...r, title: sr.title, series: r.series ?? sr.series, series_number: r.series_number ?? sr.number };
    });

    // ── Mangas : rangés dans la partie Manga (série AniList + plus haut tome lu), pas dans les livres ──
    let mangaResult: MangaImportResult = { added: [], updated: [] };
    {
      setPhase("manga");
      const cands = preview
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => !r.known && ((r.series && r.series_number != null) || MANGA_SHELF_RE.test(r.shelves ?? "")));
      setProgress({ done: 0, total: cands.length });
      const groups = new Map<number, { anilist: AniListResult; rows: MangaRow[] }>();
      const taken = new Set<number>();
      let n = 0;
      for (const { r, i } of cands) {
        const hint = MANGA_SHELF_RE.test(r.shelves ?? "");
        const name = r.series && r.series_number != null ? r.series : r.title;
        const hit = await matchManga(name, r.author, hint);
        setProgress({ done: ++n, total: cands.length });
        if (!hit) continue;
        taken.add(i);
        const g = groups.get(hit.anilist_id) ?? { anilist: hit, rows: [] };
        g.rows.push({ name, author: r.author, volume: r.series_number ?? null, status: r.status, rating: r.rating, date_read: r.date_read, date_started: r.date_started, shelfHint: hint });
        groups.set(hit.anilist_id, g);
      }
      if (groups.size) {
        mangaResult = await importMangaSeries(userId, groups);
        const rest = preview.filter((_, i) => !taken.has(i));
        preview.length = 0;
        preview.push(...rest);
      }
    }

    const { data: existing } = await supabase
      .from("books")
      .select("id, title, author, isbn13, openlibrary_work_id")
      .eq("user_id", userId);

    const existingBooks = (existing as (Pick<Book, "title" | "author" | "openlibrary_work_id"> & { id: number; isbn13?: string | null })[]) || [];
    const existingIsbns = new Set(existingBooks.map((b) => b.isbn13).filter(Boolean) as string[]);

    // B — Œuvre Open Library : une édition anglaise et sa traduction française ont
    // des ISBN totalement différents et des titres sans similarité textuelle, donc
    // ni le match ISBN ni la similarité de titre ne peuvent les rapprocher. Open
    // Library regroupe toutes les éditions/traductions d'un livre sous un même
    // identifiant "œuvre" (ex: OL82563W), résolu par ISBN.
    const isbnsNeedingResolution = new Set<string>();
    existingBooks.forEach((b) => { if (b.isbn13 && !b.openlibrary_work_id) isbnsNeedingResolution.add(b.isbn13); });
    preview.forEach((r) => { if (r.isbn13) isbnsNeedingResolution.add(r.isbn13); });

    const workIdByIsbn = new Map<string, string | null>();
    existingBooks.forEach((b) => { if (b.isbn13 && b.openlibrary_work_id) workIdByIsbn.set(b.isbn13, b.openlibrary_work_id); });
    if (isbnsNeedingResolution.size) {
      try {
        const res = await fetch("/api/openlibrary/work-id", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isbns: [...isbnsNeedingResolution] }),
        });
        const data = await res.json() as { workIds?: Record<string, string | null> };
        for (const [isbn, workId] of Object.entries(data.workIds ?? {})) {
          if (workId) workIdByIsbn.set(isbn, workId);
        }
      } catch { /* Open Library indisponible : on continue sans cette détection */ }
    }

    // Met en cache les work id nouvellement résolus sur les livres existants qui
    // n'en avaient pas encore, pour accélérer les prochains imports.
    const toCache = existingBooks.filter((b) => b.isbn13 && !b.openlibrary_work_id && workIdByIsbn.get(b.isbn13));
    if (toCache.length) {
      await Promise.all(
        toCache.map((b) => supabase.from("books").update({ openlibrary_work_id: workIdByIsbn.get(b.isbn13!) }).eq("id", b.id))
      );
    }

    const existingWorkIds = new Set(
      existingBooks.map((b) => b.isbn13 ? workIdByIsbn.get(b.isbn13) : null).filter(Boolean) as string[]
    );

    const toInsert = preview.filter((r) => {
      // A — Match ISBN13 exact
      if (r.isbn13 && existingIsbns.has(r.isbn13)) return false;
      // B — Même œuvre Open Library (doublon multilingue)
      if (r.isbn13) {
        const workId = workIdByIsbn.get(r.isbn13);
        if (workId && existingWorkIds.has(workId)) return false;
      }
      // C — Similarité titre+auteur (Dice ≥ 85 %) — doublons même langue
      const rSurname = (r.author || "").toLowerCase().split(/\s+/).pop() ?? "";
      for (const eb of existingBooks) {
        if (titleSimilarity(r.title, eb.title) >= 0.85) {
          const eSurname = (eb.author || "").toLowerCase().split(/\s+/).pop() ?? "";
          if (!rSurname || !eSurname || rSurname === eSurname ||
              eSurname.includes(rSurname) || rSurname.includes(eSurname)) {
            return false;
          }
        }
      }
      return true;
    });
    const skipped = preview.length - toInsert.length;

    // ── Phase 2 : fiche complète pour chaque livre ───────────────────────────
    // 1. Un autre membre l'a déjà importé (même ISBN, même œuvre Open Library, ou même titre de base
    //    avec un auteur compatible, ce qui couvre les titres anglais de Goodreads) : on reprend sa fiche.
    // 2. Sinon : édition française retrouvée via Open Library, puis Google Books, Wikipédia, Open Library.
    setPhase("enrich");
    setProgress({ done: 0, total: toInsert.length });

    // Un résumé Goodreads en anglais n'est gardé qu'en dernier recours : on cherche d'abord un résumé français
    const englishSummary = new Map<number, string>();
    const enriched: GRRow[] = toInsert.map((r, i) => {
      if (r.summary && !isFrench(r.summary)) { englishSummary.set(i, r.summary); return { ...r, summary: null }; }
      return { ...r };
    });

    // Fiches des autres membres, par pages de 1000 (limite de l'API)
    const pool: PoolBook[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase
        .from("books")
        .select("isbn13, title, author, cover_url, summary, published_year, genre, pages, openlibrary_work_id, series, series_number")
        .neq("user_id", userId)
        .range(from, from + 999);
      const page = (data as PoolBook[]) || [];
      pool.push(...page);
      if (page.length < 1000) break;
    }
    const community = buildCommunityIndex(pool);

    type Resolved = { title: string | null; summary: string | null; genre: string | null; year: number | null; pages: number | null; cover: string | null; workId: string | null; series: string | null; foundSeries?: { name: string; number: number | null } | null };
    const needsWeb: number[] = [];
    enriched.forEach((row, i) => {
      const workId = row.isbn13 ? (workIdByIsbn.get(row.isbn13) ?? null) : null;
      let hit = community.find({ title: row.title, author: row.author, isbn13: row.isbn13, workId });
      // Même œuvre Open Library mais autre tome (ou omnibus de la saga) : ce n'est pas le même livre
      if (hit && row.series_number != null && hit.book.series_number != null && Number(hit.book.series_number) !== Number(row.series_number)) hit = null;
      if (hit) {
        const b = hit.book;
        enriched[i] = {
          ...row,
          // Même livre, même fiche : le titre est celui déjà connu de la communauté
          title: row.known ? row.title : (b.title || row.title),
          pages: row.pages || b.pages || 0,
          cover_url: b.cover_url ?? row.cover_url ?? null,
          summary: b.summary ?? row.summary ?? null,
          genre: b.genre ?? row.genre ?? null,
          published_year: b.published_year ?? row.published_year ?? null,
          series: b.series ?? row.series ?? null,
          series_number: b.series_number ?? row.series_number ?? null,
        };
      }
      const e = enriched[i];
      // Fiche communautaire incomplète, ou livre inconnu : on cherche sur le web
      if (!hit || !e.cover_url || !e.summary || !e.genre || !e.published_year) needsWeb.push(i);
    });

    // Les livres sont enregistrés tout de suite avec ce qu'on sait déjà (Goodreads et fiches des autres membres) :
    // la recherche web, longue, vient ensuite compléter les fiches une à une. Rien n'est perdu si elle s'interrompt.
    const originalTitle = enriched.map((r) => r.rawTitle ?? r.title);
    const flat = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

    // ── Phase 3 : insertion Supabase ─────────────────────────────────────────
    setPhase("insert");
    setProgress({ done: 0, total: enriched.length });

    // Une seule version de chaque livre : titre et auteur alignés sur ceux déjà en base
    const canon = await canonicalBooks(enriched.map((r) => ({ title: r.title, author: r.author })));
    enriched.forEach((r, i) => { r.title = canon[i].title; if (canon[i].author) r.author = canon[i].author; });

    const BATCH = 25;
    let done = 0;
    const failed: string[] = [];
    const ids: (string | null)[] = enriched.map(() => null);
    for (let i = 0; i < enriched.length; i += BATCH) {
      const rows = enriched.slice(i, i + BATCH).map((r, n) => ({
        title: r.title,
        author: r.author || "Auteur inconnu",
        isbn13: r.isbn13 ?? null,
        pages: r.pages || 0,
        progress: r.status === "completed" ? (r.pages || 0) : 0,
        status: r.status,
        rating: r.rating || 0,
        notes: r.notes ? cleanReview(r.notes) : null,
        cover_url: r.cover_url ?? null,
        summary: r.summary ?? englishSummary.get(i + n) ?? null,
        published_year: r.published_year ?? null,
        genre: r.genre ?? null,
        series: r.series ?? null,
        series_number: r.series_number ?? null,
        date_read: r.status === "to-read" ? null : r.date_read,
        date_started: r.status === "to-read" ? null : r.date_started,
        import_source: "goodreads",
        user_id: userId,
        openlibrary_work_id: r.isbn13 ? (workIdByIsbn.get(r.isbn13) ?? null) : null,
      }));
      const { data: ins, error: batchErr } = await supabase.from("books").insert(rows).select("id");
      if (!batchErr && ins && ins.length === rows.length) {
        ins.forEach((x, n) => { ids[i + n] = (x as { id: string }).id; });
      } else if (!batchErr && ins) {
        // Réponse incomplète : les fiches sont enregistrées, seul le complément web est sauté pour ce lot
      } else {
        // Un seul livre fautif ne doit pas faire perdre les 24 autres : on réessaie un par un
        for (let n = 0; n < rows.length; n++) {
          const { data: one, error: oneErr } = await supabase.from("books").insert(rows[n]).select("id").single();
          if (oneErr || !one) failed.push(rows[n].title);
          else ids[i + n] = (one as { id: string }).id;
        }
      }
      done += rows.length;
      setProgress({ done, total: enriched.length });
    }

    // ── Phase 4 : compléments web, fiche par fiche, dans la limite de 12 minutes ──────────────────
    // Édition française, couverture, résumé, genre, année, saga : chaque fiche est mise à jour dès qu'elle est trouvée.
    setPhase("enrich");
    const deadline = Date.now() + 12 * 60 * 1000;
    const dropped = new Set<number>(); // doublons découverts après traduction : retirés de l'import
    const WEB_BATCH = 4;
    const runPass = async (list: number[], onStep: (n: number) => void) => {
      const queue: number[][] = [];
      for (let k = 0; k < list.length; k += WEB_BATCH) queue.push(list.slice(k, k + WEB_BATCH));
      let finished = 0;
      const worker = async () => {
        for (let idxs = queue.shift(); idxs && Date.now() < deadline; idxs = queue.shift()) {
          try {
            const res = await fetch("/api/books/enrich-import", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                rows: idxs.map((i) => ({
                  title: originalTitle[i],
                  author: enriched[i].author || null,
                  isbn13: enriched[i].isbn13,
                  workId: enriched[i].isbn13 ? (workIdByIsbn.get(enriched[i].isbn13!) ?? null) : null,
                  pages: enriched[i].pages || 0,
                  series: enriched[i].series ?? null,
                })),
              }),
            });
            const data = (await res.json()) as { results?: Resolved[] };
            const touched: number[] = [];
            (data.results ?? []).forEach((r, n) => {
              const i = idxs[n];
              const cur = enriched[i];
              const genre = cur.genre ? normalizeGenres(cur.genre).genre || cur.genre : r.genre;
              enriched[i] = {
                ...cur,
                // Titre français retrouvé ; sinon le titre d'origine reste (livre non publié en français)
                title: cur.known ? cur.title : (r.title ?? cur.title),
                cover_url: cur.cover_url ?? r.cover,
                summary: cur.summary ?? r.summary,
                genre: genre ?? null,
                published_year: cur.published_year ?? r.year,
                pages: cur.pages || r.pages || 0,
                series: cur.known ? cur.series : (r.series ?? cur.series ?? r.foundSeries?.name ?? null),
                series_number: cur.series_number ?? (cur.series ? null : r.foundSeries?.number ?? null),
              };
              // Garde-fou : un tome ne porte jamais le titre de la saga entière (omnibus trouvé par erreur)
              const e = enriched[i];
              if (e.series && !e.known && flat(e.title) === flat(e.series) && flat(originalTitle[i]) !== flat(e.series)) e.title = originalTitle[i];
              if (r.workId && cur.isbn13 && !workIdByIsbn.get(cur.isbn13)) workIdByIsbn.set(cur.isbn13, r.workId);
              touched.push(i);
            });
            // Titre traduit : on revérifie ta bibliothèque (doublon sous un autre nom) puis les fiches des autres membres
            for (const i of touched) {
              const e = enriched[i];
              if (dropped.has(i) || e.title === originalTitle[i]) continue;
              const eSurname = (e.author || "").toLowerCase().split(/\s+/).pop() ?? "";
              const dup = existingBooks.some((eb) => {
                if (titleSimilarity(e.title, eb.title) < 0.85) return false;
                const bSurname = (eb.author || "").toLowerCase().split(/\s+/).pop() ?? "";
                return !eSurname || !bSurname || eSurname === bSurname || bSurname.includes(eSurname) || eSurname.includes(bSurname);
              });
              if (dup && ids[i]) {
                const { error: delErr } = await supabase.from("books").delete().eq("id", ids[i]!);
                if (!delErr) { ids[i] = null; dropped.add(i); continue; }
              }
              const workId = e.isbn13 ? (workIdByIsbn.get(e.isbn13) ?? null) : null;
              const hit = community.find({ title: e.title, author: e.author, isbn13: e.isbn13, workId });
              if (hit && !(e.series_number != null && hit.book.series_number != null && Number(hit.book.series_number) !== Number(e.series_number))) {
                const b = hit.book;
                enriched[i] = {
                  ...e,
                  title: e.known ? e.title : (b.title || e.title),
                  cover_url: e.cover_url ?? b.cover_url ?? null,
                  summary: e.summary ?? b.summary ?? null,
                  genre: e.genre ?? b.genre ?? null,
                  published_year: e.published_year ?? b.published_year ?? null,
                  pages: e.pages || b.pages || 0,
                  series: e.series ?? b.series ?? null,
                  series_number: e.series_number ?? b.series_number ?? null,
                };
              }
            }
            if (touched.length) {
              const c2 = await canonicalBooks(touched.map((i) => ({ title: enriched[i].title, author: enriched[i].author })));
              touched.forEach((i, n) => { enriched[i].title = c2[n].title; });
              await Promise.all(touched.filter((i) => !dropped.has(i)).map((i) => {
                const e = enriched[i];
                const id = ids[i];
                if (!id) return null;
                const patch: Record<string, unknown> = { title: e.title };
                if (e.cover_url) patch.cover_url = e.cover_url;
                if (e.summary) patch.summary = e.summary;
                if (e.genre) patch.genre = e.genre;
                if (e.published_year) patch.published_year = e.published_year;
                if (e.pages) { patch.pages = e.pages; if (e.status === "completed") patch.progress = e.pages; }
                if (e.series) patch.series = e.series;
                if (e.series_number != null) patch.series_number = e.series_number;
                return supabase.from("books").update(patch).eq("id", id);
              }));
            }
          } catch { /* service indisponible : la fiche garde les données Goodreads */ }
          finished += idxs.length;
          onStep(Math.min(list.length, finished));
        }
      };
      // Deux lots en parallèle : deux fois plus vite sans saturer les services externes
      await Promise.all([worker(), worker()]);
    };
    const incomplete = (i: number) => {
      const e = enriched[i];
      return !e.cover_url || !e.summary || !e.genre || !e.published_year || !isFrench(e.summary ?? "");
    };
    setProgress({ done: 0, total: needsWeb.length });
    await runPass(needsWeb, (n) => setProgress({ done: n, total: needsWeb.length }));
    for (let pass = 0; pass < 2 && Date.now() < deadline; pass++) {
      const again = needsWeb.filter(incomplete);
      if (!again.length) break;
      setPhase("retry");
      setProgress({ done: 0, total: again.length });
      await new Promise((r) => setTimeout(r, 4000));
      await runPass(again, (n) => setProgress({ done: n, total: again.length }));
    }

    setImporting(false);
    setPhase(null);
    window.onbeforeunload = null;
    // Copie des couvertures dans notre stockage (chargement rapide ensuite), quatre à la fois, au plus 4 minutes
    setPhase("covers");
    const toMirror = ids.map((id, i) => ({ id, i })).filter((x) => x.id && enriched[x.i].cover_url && !dropped.has(x.i));
    setProgress({ done: 0, total: toMirror.length });
    const mirrorUntil = Date.now() + 4 * 60 * 1000;
    let mirrored = 0;
    const mirrorQueue = [...toMirror];
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let x = mirrorQueue.shift(); x && Date.now() < mirrorUntil; x = mirrorQueue.shift()) {
        await fetch("/api/books/mirror-cover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId: x.id }) }).catch(() => null);
        mirrored++;
        setProgress({ done: mirrored, total: toMirror.length });
      }
    }));

    const kept = enriched.filter((_, i) => !dropped.has(i));
    setResult({
      inserted: enriched.length - failed.length - dropped.size,
      skipped: skipped + dropped.size,
      failed,
      incomplete: kept.filter((r) => !r.cover_url || !r.summary).length,
      toRead: kept.filter((r) => r.status === "to-read").length,
      completed: kept.filter((r) => r.status === "completed").length,
      reading: kept.filter((r) => r.status === "reading").length,
      manga: mangaResult,
    });
    setPreview(null);
    onDone();
  };

  if (result) {
    const m = result.manga;
    const mangaCount = m.added.length + m.updated.length;
    const hasManga = userUniverses(user).includes("manga");
    const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-success-soft bg-success-soft p-4">
        <div>
          <p className="font-serif text-[16px] font-semibold text-success">Import terminé</p>
          <p className="mt-0.5 text-[12px] text-ink-2">Voici ce qui a été fait.</p>
        </div>

        <div className="flex flex-col gap-2 rounded-xl bg-card px-3.5 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] font-semibold text-ink">Livres importés</span>
            <span className="nums font-serif text-[20px] font-black text-ink">{result.inserted}</span>
          </div>
          {result.inserted > 0 && (
            <p className="text-[12px] text-muted">
              {[
                result.completed > 0 ? plural(result.completed, "terminé") : null,
                result.reading > 0 ? `${result.reading} en cours` : null,
                result.toRead > 0 ? `${result.toRead} dans Envie de lire` : null,
              ].filter(Boolean).join(" · ")}
            </p>
          )}
          {result.skipped > 0 && (
            <p className="text-[12px] text-muted">{plural(result.skipped, "livre")} déjà dans ta bibliothèque : ignoré{result.skipped > 1 ? "s" : ""}.</p>
          )}
        </div>

        {mangaCount > 0 && (
          <div className="flex flex-col gap-2 rounded-xl bg-card px-3.5 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] font-semibold text-ink">Mangas ajoutés dans la partie Manga</span>
              <span className="nums font-serif text-[20px] font-black text-ink">{mangaCount}</span>
            </div>
            <ul className="flex flex-col gap-0.5 text-[12px] text-ink-2">
              {m.added.map((x) => (
                <li key={"a" + x.title}>{x.title}{x.volume ? ` — tome ${x.volume}` : ""}</li>
              ))}
              {m.updated.map((x) => (
                <li key={"u" + x.title}>{x.title} — tome avancé à {x.volume}</li>
              ))}
            </ul>
            <p className="text-[11.5px] text-muted">Ils n'apparaissent pas dans tes livres : retrouve-les côté Manga.</p>
            {hasManga ? (
              <Link href="/manga" className="self-start text-[12px] font-semibold text-violet-deep underline">Voir mes mangas</Link>
            ) : (
              <p className="text-[11.5px] text-muted">Active l'univers Manga dans tes paramètres pour les voir.</p>
            )}
          </div>
        )}

        {result.incomplete > 0 && (
          <p className="text-[12px] text-muted">
            {plural(result.incomplete, "fiche")} sans couverture ou résumé : « Couvertures manquantes », juste au-dessus, les complétera.
          </p>
        )}
        {result.failed.length > 0 && (
          <p className="text-[12px] font-semibold text-danger">
            {plural(result.failed.length, "livre")} non importé{result.failed.length > 1 ? "s" : ""} : {result.failed.slice(0, 5).join(", ")}{result.failed.length > 5 ? "…" : ""}. Relance l'import : les livres déjà ajoutés seront ignorés.
          </p>
        )}
        <button onClick={() => setResult(null)} className="self-start text-xs font-medium text-success underline">
          Importer un autre fichier
        </button>
      </div>
    );
  }

  if (preview) {
    const completed = preview.filter((r) => r.status === "completed").length;
    const reading = preview.filter((r) => r.status === "reading").length;
    const toRead = preview.filter((r) => r.status === "to-read").length;
    const shown = preview.length - (includeToRead ? 0 : toRead);
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl border border-line bg-card p-4">
          <p className="font-serif text-[14px] font-semibold text-ink">
            {shown} livre{shown > 1 ? "s" : ""} à importer
          </p>
          <div className="mt-1.5 flex gap-3 text-[12px] text-muted">
            <span>{completed} terminé{completed > 1 ? "s" : ""}</span>
            {reading > 0 && <span>{reading} en cours</span>}
            {toRead > 0 && includeToRead && <span>{toRead} à lire</span>}
          </div>
          {toRead > 0 && !importing && (
            <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
              <input type="checkbox" checked={includeToRead} onChange={(e) => setIncludeToRead(e.target.checked)} className="h-4 w-4 accent-[var(--color-violet)]" />
              Importer aussi ma liste « à lire » ({toRead})
            </label>
          )}
          {!importing && <p className="mt-2.5 text-[11px] leading-relaxed text-muted">Les livres déjà dans ta bibliothèque sont ignorés. Compte quelques minutes selon la taille de ta liste ; garde cette page ouverte.</p>}
          {importing && (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className={phase === "enrich" || phase === "manga" ? "text-violet-deep" : "text-muted"}>
                  {phase === "manga" ? "Repérage des mangas…" : phase === "enrich" || phase === "retry" ? "Recherche des fiches complètes…" : phase === "covers" ? "Enregistrement des couvertures…" : "Fiches complètes"}
                </span>
                <span className={phase === "insert" ? "text-violet-deep" : "text-muted"}>
                  {phase === "insert" ? "Import en base…" : "En attente"}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#e6decc]">
                <div
                  className="h-full rounded-full bg-violet transition-all duration-300"
                  style={{ width: `${progress.total > 0 ? (progress.done / progress.total) * 100 : 0}%` }}
                />
              </div>
              <p className="text-center text-[11px] text-muted">
                {progress.done} / {progress.total}
                {phase === "enrich" && " — couverture, résumé, genres et titre français"}
                {phase === "retry" && " — vérification des fiches encore incomplètes"}
              </p>
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setPreview(null)} className="flex-1 text-sm">
            Annuler
          </Button>
          <Button onClick={handleImport} disabled={importing} className="flex-1 text-sm">
            {importing
              ? phase === "enrich"
                ? "Enrichissement…"
                : "Import en cours…"
              : "Importer maintenant"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Sélecteur de mode */}
      <div className="flex overflow-hidden rounded-xl border border-line text-[12.5px] font-semibold">
        <button
          onClick={() => { setMode("auto"); setError(null); }}
          className={`flex-1 py-2 transition-colors ${mode === "auto" ? "bg-violet text-cream" : "bg-card text-muted hover:text-ink"}`}
        >
          Automatique
        </button>
        <button
          onClick={() => { setMode("csv"); setError(null); }}
          className={`flex-1 border-l border-line py-2 transition-colors ${mode === "csv" ? "bg-violet text-cream" : "bg-card text-muted hover:text-ink"}`}
        >
          Fichier CSV
        </button>
      </div>

      {mode === "auto" ? (
        <div className="flex flex-col gap-4">
          {/* 3 étapes style Lexu */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-paper px-4 py-3.5">
            {[
              { n: 1, title: "Connectez-vous à Goodreads", desc: "Ouvrez votre profil Goodreads et copiez l'URL depuis la barre d'adresse." },
              { n: 2, title: "Vos étagères sont analysées", desc: "SWENA récupère automatiquement votre bibliothèque lue depuis le flux public." },
              { n: 3, title: "Vos livres sont importés", desc: "Chaque livre est enrichi (couverture, résumé, genre, titre français) puis ajouté à votre collection. Compte quelques minutes si ta bibliothèque est grande : on prend le temps de chercher les bonnes infos." },
            ].map(({ n, title, desc }) => (
              <div key={n} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-soft font-mono text-[11px] font-black text-violet-deep">
                  {n}
                </span>
                <div>
                  <p className="text-[12.5px] font-semibold text-ink">{title}</p>
                  <p className="text-[11.5px] leading-relaxed text-muted">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Avertissement de confidentialité */}
          <p className="rounded-xl bg-input px-3 py-2 text-[11px] leading-relaxed text-muted">
            Vos identifiants Goodreads ne sont ni stockés ni transmis. Seule la liste de vos livres est récupérée. Colle le lien RSS de ta page « Mes livres » sur Goodreads (lien RSS en bas de page), ou passe par le fichier CSV.
          </p>

          {/* Champ URL */}
          <input
            type="url"
            value={goodreadsUrl}
            onChange={(e) => setGoodreadsUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAutoFetch()}
            placeholder="Lien RSS : https://www.goodreads.com/review/list_rss/12345678?key=..."
            className="w-full rounded-xl border border-line bg-input px-3 py-2.5 text-[13px] text-ink placeholder:text-muted focus:border-violet focus:outline-none"
          />

          {error && (
            <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3 py-2 text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <Button
            onClick={handleAutoFetch}
            disabled={fetchingRss || !goodreadsUrl.trim()}
            className="w-full text-sm"
          >
            {fetchingRss ? "Connexion en cours…" : "Se connecter a Goodreads"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-relaxed text-ink-2">
            Exporte ton historique depuis <span className="font-semibold">Goodreads</span> (Mon profil → Importer/Exporter → Exporter la bibliothèque), puis charge le fichier CSV ici.
            Les livres déjà présents ne seront pas dupliqués.
          </p>
          {error && (
            <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3 py-2 text-xs font-medium text-danger">
              {error}
            </p>
          )}
          <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} className="hidden" />
          <Button onClick={() => fileRef.current?.click()} variant="ghost" className="w-full text-sm">
            Choisir le fichier CSV Goodreads
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Enrichissement bibliothèque ─────────────────────────────────────────────
// Tente d'abord via la route admin (tous les livres du club, service role key).
// Fallback sur les propres livres de l'utilisateur si la clé n'est pas configurée.

function EnrichLibrary({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [mode, setMode] = useState<"club" | "own" | "update" | null>(null);
  const [result, setResult] = useState<{ updated: number; noMatch: number } | null>(null);
  const [serviceKeyMissing, setServiceKeyMissing] = useState(false);
  // Enrichir tout le club modifie les livres de tous les membres : réservé à l'admin
  const { user } = useAuth();
  const isAdmin = isAdminUser(user);

  // ── Enrichissement via route admin (tous les livres) ──────────────────────
  const handleEnrichAll = async () => {
    setRunning(true);
    setMode("club");
    setResult(null);
    setServiceKeyMissing(false);

    let offset = 0;
    let totalUpdated = 0;
    let totalNoMatch = 0;
    const LIMIT = 5;

    while (true) {
      let res: Response;
      try {
        res = await adminFetch("/api/admin/enrich-all", {
          method: "POST",
          body: JSON.stringify({ offset, limit: LIMIT }),
        });
      } catch {
        break;
      }

      if (res.status === 503) {
        setServiceKeyMissing(true);
        setRunning(false);
        setMode(null);
        return;
      }

      if (!res.ok) break;

      const data = await res.json();
      offset = data.offset;
      totalUpdated += data.updated ?? 0;
      totalNoMatch += data.noMatch ?? 0;
      setProgress({ done: offset, total: data.total });

      if (data.done) break;
    }

    setRunning(false);
    setResult({ updated: totalUpdated, noMatch: totalNoMatch });
    onDone();
  };

  // ── Fallback : seulement les livres de l'utilisateur (sans service key) ──
  const handleEnrichOwn = async () => {
    setRunning(true);
    setMode("own");
    setResult(null);

    const { data: rawBooks } = await supabase
      .from("books")
      .select("id, title, author, isbn13")
      .eq("user_id", userId)
      .or("cover_url.is.null,cover_url.eq.");

    const toEnrich = (rawBooks as (Pick<Book, "id" | "title" | "author"> & { isbn13?: string | null })[]) || [];
    setProgress({ done: 0, total: toEnrich.length });

    let updated = 0;
    let noMatch = 0;

    for (let i = 0; i < toEnrich.length; i++) {
      const book = toEnrich[i];
      try {
        const q = `${book.title} ${book.author || ""}`.trim();
        const apiRes = await fetch(`/api/books/search?q=${encodeURIComponent(q)}`);
        let best = null;
        if (apiRes.ok) {
          best = (await apiRes.json()).results?.[0] ?? null;
        }

        // Fallback Open Library si Google Books n'a pas de couverture
        let coverUrl = best?.coverUrl ?? null;
        if (!coverUrl) {
          coverUrl = await fetchOpenLibraryCover(book.title, book.author || "", book.isbn13);
        }

        if (coverUrl) {
          await supabase.from("books").update({ cover_url: coverUrl }).eq("id", book.id);
          updated++;
        } else {
          noMatch++;
        }
      } catch {
        noMatch++;
      }
      setProgress({ done: i + 1, total: toEnrich.length });
      if (i < toEnrich.length - 1) await new Promise((r) => setTimeout(r, 300));
    }

    setRunning(false);
    setResult({ updated, noMatch });
    onDone();
  };

  if (result) {
    const scope = mode === "club" ? "tous les membres" : "ta bibliothèque";
    return (
      <div className="rounded-2xl border border-[#cfe0cf] bg-[#eaf1ea] px-4 py-3">
        <p className="text-[13px] font-semibold text-success">Enrichissement terminé !</p>
        <p className="mt-0.5 text-[12px] text-ink-2">
          {result.updated} livre{result.updated > 1 ? "s" : ""} enrichi{result.updated > 1 ? "s" : ""} ({scope})
          {result.noMatch > 0 && ` · ${result.noMatch} sans résultat`}.
        </p>
        <button onClick={() => { setResult(null); setMode(null); }} className="mt-1.5 text-[11px] font-medium text-success underline">
          Relancer
        </button>
      </div>
    );
  }

  if (running) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-medium text-violet-deep">
          {mode === "club" ? "🌐 Enrichissement pour tout le club…" : mode === "update" ? "🔄 Mise à jour des données en cours…" : "🖼️ Enrichissement de ta bibliothèque…"}
        </p>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#e6decc]">
          <div
            className="h-full rounded-full bg-violet transition-all duration-300"
            style={{ width: `${progress.total > 0 ? (progress.done / progress.total) * 100 : 0}%` }}
          />
        </div>
        <p className="text-center text-[11px] text-muted">
          {progress.done} / {progress.total}
        </p>
      </div>
    );
  }

  if (serviceKeyMissing) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3 py-2.5 text-[12px] text-danger">
          <p className="font-semibold">Service Role Key manquante</p>
          <p className="mt-0.5 text-[11px]">
            Pour enrichir tous les livres du club, ajoute{" "}
            <code className="rounded bg-[#f0d9d4] px-1 font-mono text-[11px]">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
            dans <strong>.env.local</strong> et dans les variables Vercel (Dashboard → Settings → Environment Variables).
          </p>
          <p className="mt-1 text-[11px]">
            Récupère-la sur : Supabase Dashboard → Settings → API → service_role
          </p>
        </div>
        <Button variant="ghost" onClick={handleEnrichOwn} className="w-full text-sm">
          🖼️ Enrichir mes livres uniquement
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {isAdmin && (
        <Button onClick={handleEnrichAll} className="w-full text-sm">
          Enrichir tous les livres du club
        </Button>
      )}
      <Button variant={isAdmin ? "ghost" : undefined} onClick={handleEnrichOwn} className="w-full text-sm">
        {isAdmin ? "Enrichir mes livres uniquement" : "Enrichir mes livres"}
      </Button>
    </div>
  );
}

// ── Timeline Historique (aperçu) ────────────────────────────────────────────

interface TLPreviewEvent {
  id: string;
  title: string;
  start_year: number;
  end_year: number | null;
  book_cover_url: string | null;
  book_title: string | null;
}

function fmtYear(y: number): string {
  return y < 0 ? `${Math.abs(y)} av. J.-C.` : String(y);
}
function fmtPeriod(start: number, end: number | null): string {
  return end != null ? `${fmtYear(start)} – ${fmtYear(end)}` : fmtYear(start);
}

const PREVIEW_COUNT = 3;

function TimelineSection() {
  const [events, setEvents] = useState<TLPreviewEvent[]>([]);
  const [total,  setTotal]  = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser || cancelled) { setLoading(false); return; }
      let { data, count, error } = await supabase
        .from("user_timeline_events")
        .select("id, title, start_year, end_year, book_cover_url, book_title", { count: "exact" })
        .eq("user_id", authUser.id)
        .order("start_year", { ascending: true })
        .limit(PREVIEW_COUNT);
      if (error) {
        const res = await supabase
          .from("user_timeline_events")
          .select("id, title, start_year, end_year", { count: "exact" })
          .eq("user_id", authUser.id)
          .order("start_year", { ascending: true })
          .limit(PREVIEW_COUNT);
        data = res.data as typeof data;
        count = res.count;
      }
      if (cancelled) return;
      setEvents((data ?? []) as TLPreviewEvent[]);
      setTotal(count ?? 0);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const extra = total - PREVIEW_COUNT;

  return (
    <Link
      href="/frise"
      className="block rounded-2xl border border-line bg-card p-4 transition-colors hover:border-violet/40"
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-serif text-[15px] font-medium text-ink">Ma Frise Historique</h3>
          <p className="mt-0.5 text-[11px] text-muted">
            {loading ? "Chargement…" : total === 0 ? "Aucun repère · commence sur la frise" : `${total} repère${total > 1 ? "s" : ""}`}
          </p>
        </div>
        <span className="shrink-0 text-[13px] text-muted">›</span>
      </div>

      {!loading && events.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {events.map((ev) => (
            <div key={ev.id} className="flex items-center gap-2.5">
              <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet/50" />
              <span className="shrink-0 font-serif text-[10px] font-semibold text-violet-deep">
                {fmtPeriod(ev.start_year, ev.end_year)}
              </span>
              <p className="flex-1 truncate text-[12px] font-medium text-ink">{ev.title}</p>
              {ev.book_cover_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={ev.book_cover_url}
                  alt={ev.book_title ?? ""}
                  className="h-7 w-5 shrink-0 rounded object-cover opacity-80"
                />
              )}
            </div>
          ))}

          {extra > 0 && (
            <p className="mt-1 text-[11px] font-medium text-violet-deep">
              + {extra} autre{extra > 1 ? "s" : ""} · voir la frise complète →
            </p>
          )}
        </div>
      )}
    </Link>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function OutilsPage() {
  const { user } = useAuth();
  const userId = user?.id;

  return (
    <div className="animate-fadeIn flex flex-col gap-5 pt-4">
      <header className="flex items-center gap-3">
        <Link href="/compte" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink">
          ‹
        </Link>
        <h1 className="font-serif text-2xl font-black text-ink">Outils avancés</h1>
      </header>

      <TimelineSection />

      <div className="rounded-2xl border border-line bg-card p-4">
        <h3 className="font-serif text-[15px] font-medium text-ink">Couvertures manquantes</h3>
        <p className="mt-0.5 text-[11px] text-muted">
          Récupère automatiquement les couvertures, résumés et genres depuis Google Books.
        </p>
        <div className="mt-3">
          {userId && <EnrichLibrary userId={userId} onDone={() => {}} />}
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-card p-4">
        <h3 className="font-serif text-[15px] font-medium text-ink">Import Goodreads</h3>
        <div className="mt-3">
          {userId && <GoodreadsImport userId={userId} onDone={() => {}} />}
        </div>
      </div>

      <ReferralSection userId={userId} />
    </div>
  );
}
