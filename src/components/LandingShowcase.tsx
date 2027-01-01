// Ce que Swena a de différent, pour la page d'accueil visiteur : les amis, les statistiques, le calendrier.
// Les écrans reprennent ceux de l'appli ; les comptes et les chiffres sont inventés, les couvertures viennent de Swena.
import type { CatalogBook } from "../lib/explore";
import { BADGE_DEFS } from "../lib/badges";
import { BOOK_PANEL } from "../lib/panel";
import { ChampionFrost } from "./ChampionWinterVariants";
import BookmarkBadge from "./BookmarkArt";

const fr = (n: number) => n.toLocaleString("fr-FR");

function Head({ title, text, center = false }: { title: string; text: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : ""}>
      <h2 className="font-serif text-[28px] font-black leading-[1.12] text-ink md:text-[40px]">{title}</h2>
      <p className={`mt-3 text-[15px] leading-relaxed text-ink-2 md:text-[16px] ${center ? "mx-auto max-w-xl" : "max-w-md"}`}>{text}</p>
    </div>
  );
}

const Example = () => <p className="mt-5 text-center text-[11.5px] text-muted">Exemple avec des comptes et des chiffres inventés</p>;

/* ── 1. Les amis ─────────────────────────────────────────────────────────── */

const FRIENDS: { day?: string; who: string; color: string; pages: number; at: number; likes: number; rating?: string; champion?: boolean }[] = [
  { day: "Aujourd'hui", who: "Camille", color: "#723fd1", pages: 86, at: 0.58, likes: 4, champion: true },
  { who: "Hugo", color: "#4e8c8a", pages: 41, at: 0.34, likes: 2 },
  { who: "Jade", color: "#9b5c8f", pages: 0, at: 1, likes: 6, rating: "4.5" },
  { day: "Hier", who: "Inès", color: "#5b6ba8", pages: 64, at: 0.81, likes: 3 },
  { who: "Malo", color: "#8c6a4a", pages: 28, at: 0.17, likes: 1 },
  { who: "Camille", color: "#723fd1", pages: 52, at: 0.44, likes: 5 },
];

function Activity({ books }: { books: CatalogBook[] }) {
  return (
    <div className="mx-auto max-w-4xl">
      <p className="mb-3 font-serif text-[18px] font-semibold italic text-ink">Activité du club</p>
      <ChampionFrost champion={{ name: "Camille", pages: 86 }} yesterday={{ name: "Inès", pages: 64 }} />
      <div className="no-scrollbar -mx-6 mt-4 flex gap-3.5 overflow-x-auto px-6 pb-1 md:mx-0 md:px-0">
        {FRIENDS.slice(0, books.length).map((f, i) => {
          const b = books[i];
          const page = Math.min(b.pages, Math.max(Math.round(b.pages * f.at), f.pages + 12));
          return (
            <div key={i} className="w-[128px] shrink-0">
              <p className="h-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{f.day}</p>
              <div className="flex items-center gap-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: f.color }}>{f.who[0]}</span>
                <span className="text-[12px] font-semibold text-ink">{f.who}</span>
              </div>
              <div className="relative mt-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.cover!} alt={b.title} loading="lazy" className="aspect-[3/4] w-full rounded-[4px] object-cover shadow-sm" />
                {f.champion && (
                  <span className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-violet-deep shadow-sm" title="Champion du jour">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fde68a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9H4.500a2.500 2.500 0 0 1 0-5H6M18 9h1.500a2.500 2.500 0 0 0 0-5H18M6 2h12v7a6 6 0 0 1-12 0zM12 15v6M7 22h10" /></svg>
                  </span>
                )}
              </div>
              <p className="mt-2 truncate text-[11px] font-semibold text-ink">{b.title}</p>
              <p className="truncate text-[10px] text-muted">{b.author}</p>
              <p className={`mt-1.5 text-[11px] font-semibold ${f.rating ? "text-gold" : "text-ink-2"}`}>{f.rating ? `★ ${f.rating}` : `+${f.pages} p.`}</p>
              <div className={`mt-1.5 h-[3px] overflow-hidden rounded-full bg-line ${f.rating ? "invisible" : ""}`}><div className="h-full rounded-full bg-violet" style={{ width: `${(page / b.pages) * 100}%` }} /></div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted">
                <span>{f.rating ? "Terminé" : `p. ${page} / ${b.pages}`}</span>
                <span className="font-bold" style={{ color: "#e05c7a" }}>♥ {f.likes}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const CHAMPION_STEPS = [
  ["Tu lis", "Après ta lecture, tu notes la page où tu t'es arrêté. Ça prend quelques secondes."],
  ["Tu passes devant", "Celui ou celle qui a lu le plus de pages dans la journée devient champion du jour."],
  ["On recommence demain", "Les compteurs repartent à zéro chaque jour, et tes trophées restent dans tes statistiques."],
];

/* ── 2. Les statistiques ─────────────────────────────────────────────────── */

const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"];
const PAGES = [1180, 1020, 1340, 1260, 980, 1410, 1650, 1720, 1130, 1060, 940, 1130]; // 14 820 au total
const BOOKS = [3, 3, 4, 3, 2, 4, 5, 5, 3, 3, 2, 4]; // 41 au total

function Curve({ title, data, max, ticks, id }: { title: string; data: number[]; max: number; ticks: number[]; id: string }) {
  const L = 34, R = 314, T = 10, B = 120;
  const pt = data.map((v, i) => [L + (i * (R - L)) / 11, B - (v / max) * (B - T)] as const);
  const r = (n: number) => Math.round(n * 10) / 10;
  const line = pt.map(([x, y], i) => {
    if (!i) return `M${r(x)} ${r(y)}`;
    const [px, py] = pt[i - 1], m = (px + x) / 2;
    return `C${r(m)} ${r(py)} ${r(m)} ${r(y)} ${r(x)} ${r(y)}`;
  }).join("");
  return (
    <div className={`${BOOK_PANEL} min-w-0 p-4`}>
      <p className="font-serif text-[15px] font-medium text-ink">{title}</p>
      <svg viewBox="0 0 326 140" className="mt-2 w-full" role="img" aria-label={`${title}, mois par mois`}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--color-violet)" stopOpacity=".28" /><stop offset="1" stopColor="var(--color-violet)" stopOpacity="0" /></linearGradient></defs>
        {[0, ...ticks].map((t) => {
          const y = B - (t / max) * (B - T);
          return <g key={t}><line x1={L} x2={R} y1={y} y2={y} stroke="var(--color-line)" /><text x={L - 7} y={y + 3} textAnchor="end" fontSize="9" fill="var(--color-muted)">{t ? fr(t) : ""}</text></g>;
        })}
        <path d={`${line}L${R} ${B}L${L} ${B}Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="var(--color-violet)" strokeWidth="2.4" strokeLinecap="round" />
        {MONTHS.map((m, i) => <text key={m} x={pt[i][0]} y={135} textAnchor="middle" fontSize="8.5" fill="var(--color-muted)">{m}</text>)}
      </svg>
    </div>
  );
}

function Stats() {
  const tiles = [["Pages lues", fr(14820), ""], ["Livres lus", "41", ""], ["Moyenne / jour", "41", "pages"], ["Journée record", "186", "pages"]];
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <div className="grid grid-cols-2 gap-x-5 gap-y-5 md:grid-cols-4">
        {tiles.map(([l, n, u]) => (
          <div key={l} className={`${BOOK_PANEL} px-4 py-3.5`}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{l}</p>
            <p className="mt-1 whitespace-nowrap font-serif text-[24px] font-black leading-tight text-ink">{n}{u && <span className="ml-1 text-[12px] font-medium text-muted">{u}</span>}</p>
          </div>
        ))}
      </div>
      <div className={`${BOOK_PANEL} p-4`}>
        <div className="flex items-center gap-3.5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-ink/70 bg-violet text-cream">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="M12 3C9 6.500 8.500 9.500 10.500 12.500C8.500 12 7.500 10 8.500 8C5.500 11 5 16.500 8.500 19.500C9.500 20.500 10.800 21 12 21C15.500 21 19 17.500 19 14C19 11 17 9 15 8C16 10.500 14.500 12.500 13 12C14.500 9 14 5.500 12 3Z" /></svg>
          </span>
          <div className="flex-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Série en cours</p>
            <p className="font-serif text-3xl font-bold leading-none text-ink">34 <span className="text-sm font-semibold text-muted">jours</span></p>
          </div>
          <div className="text-right">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Record</p>
            <p className="font-serif text-2xl font-bold leading-none text-ink">96 <span className="text-xs font-semibold text-muted">j.</span></p>
          </div>
        </div>
        <div className="mt-3.5 flex gap-1" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => <span key={i} className={`h-6 flex-1 rounded-[4px] border ${i < 13 ? "border-violet-deep/60 bg-violet" : "border-dashed border-ink/60"}`} />)}
        </div>
        <p className="mt-3 text-[12.5px] text-muted">Chaque jour où tu lis allonge ta série. Quelques pages suffisent pour la garder.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Curve id="landing-pages" title="Pages lues" data={PAGES} max={1800} ticks={[900, 1800]} />
        <Curve id="landing-livres" title="Livres lus" data={BOOKS} max={6} ticks={[3, 6]} />
      </div>
    </div>
  );
}

/* ── 3. Le calendrier ────────────────────────────────────────────────────── */

/** Octobre 2026 commence un jeudi. Livre lu chaque jour (numéro), null = pas de lecture. */
const OCTOBER: (number | null)[] = [0, 0, 0, 0, 1, 1, 1, null, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, null, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5];
const TWO_BOOKS = 15; // ce jour-là, deux livres : le deuxième dépasse derrière

function Calendar({ books }: { books: CatalogBook[] }) {
  const img = (i: number, cls = "") => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={books[i].cover!} alt="" loading="lazy" className={`absolute inset-0 h-full w-full rounded-[3px] object-cover shadow-md ${cls}`} />
  );
  return (
    <div className="mx-auto w-full max-w-[460px] rounded-3xl border border-line bg-paper p-4 shadow-[0_24px_50px_-28px_rgba(40,20,90,0.45)]" role="img" aria-label="Calendrier d'octobre 2026 : la couverture du livre lu chaque jour">
      <p className="text-center font-serif text-[17px] font-semibold text-ink">Octobre 2026</p>
      <p className="text-center text-[11.5px] text-muted">29 jours de lecture · 6 livres</p>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => <span key={i} className="text-center text-[10px] font-bold text-muted">{d}</span>)}
        {[0, 1, 2].map((i) => <span key={`v${i}`} />)}
        {OCTOBER.map((b, i) => (
          <div key={i} className={`relative isolate aspect-[2/3] ${b === null ? "rounded-md bg-card/70" : ""} ${i + 1 === TWO_BOOKS ? "z-10" : ""}`}>
            {i + 1 === TWO_BOOKS && img(3, "origin-bottom-left translate-x-[3px] rotate-[8deg] -z-10")}
            {b !== null && img(b)}
            {b !== null && <span className="absolute inset-x-0 bottom-0 h-6 rounded-b-[3px] bg-gradient-to-t from-black/75 to-transparent" />}
            <span className={`absolute bottom-1 left-1 font-serif text-[12px] font-black leading-none ${b === null ? "text-muted" : "text-white"}`}>{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── 4. Le reste ─────────────────────────────────────────────────────────── */

const MORE: [string, string][] = [
  ["Objectifs", "Choisis un nombre de livres ou de pages pour l'année et suis ton avance."],
  ["Clubs et messages", "Lisez le même livre à plusieurs et parlez-en au fil des pages."],
  ["Avis et citations", "Note tes livres au dixième près et garde les phrases qui t'ont marqué."],
  ["Manga", "Un espace à part pour ta mangathèque, tes tomes et tes chapitres."],
  ["Import facile", "Récupère ton historique Goodreads ou scanne le code-barres d'un livre."],
  ["Wrapped", "En janvier, toute ton année de lecture racontée en images."],
];

export default function LandingShowcase({ books }: { books: CatalogBook[] }) {
  const badges = [1, 2, 3].flatMap((t) => BADGE_DEFS.filter((d) => d.tier === t && !d.isSpecial && !d.startDate).slice(t, t + 1));
  const wrap = "mx-auto w-full max-w-6xl px-6 py-14 md:px-10 md:py-20";
  return (
    <>
      {books.length >= 6 && (
        <section className="border-t border-line">
          <div className={wrap}>
            <Head center title="Lis avec tes amis" text="Tu vois ce que tes amis lisent, où ils en sont et ce qu'ils en pensent. Tu peux aimer, commenter et te comparer à eux, tous les jours." />
            <div className="mt-9"><Activity books={books.slice(0, 6)} /></div>
            <div className="mx-auto mt-10 max-w-4xl">
              <h3 className="font-serif text-[20px] font-extrabold text-ink">Le champion du jour, comment ça marche ?</h3>
              <ol className="mt-4 grid gap-4 md:grid-cols-3 md:gap-6">
                {CHAMPION_STEPS.map(([t, d], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet text-[14px] font-bold text-white">{i + 1}</span>
                    <div><p className="text-[14.5px] font-bold text-ink">{t}</p><p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2">{d}</p></div>
                  </li>
                ))}
              </ol>
            </div>
            <Example />
          </div>
        </section>
      )}

      <section className="border-t border-line bg-violet-soft/40">
        <div className={wrap}>
          <Head center title="Regarde ta lecture en chiffres" text="Pages, livres, rythme, records et série de jours : tes statistiques se calculent toutes seules dès que tu notes une lecture." />
          <div className="mt-9"><Stats /></div>
          <Example />
        </div>
      </section>

      {books.length >= 12 && (
        <section className="border-t border-line">
          <div className={`${wrap} grid items-center gap-9 md:grid-cols-2 md:gap-14`}>
            <Head title="Chaque jour de lecture a sa couverture" text="Le calendrier se remplit avec les livres que tu lis. D'un coup d'œil, tu revois ton mois, tes longues soirées et le livre que tu as dévoré en trois jours." />
            <Calendar books={books.slice(6, 12)} />
          </div>
        </section>
      )}

      <section className="border-t border-line">
        <div className={`${wrap} grid items-center gap-10 md:grid-cols-[2fr_3fr] md:gap-14`}>
          <div className="text-center md:text-left">
            <h2 className="font-serif text-[26px] font-black leading-[1.12] text-ink md:text-[34px]">Des badges à débloquer</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-2">Chaque étape de ta vie de lecteur débloque un marque-page illustré par une œuvre d&apos;art.</p>
            <div className="mt-6 flex justify-center gap-5 md:justify-start">
              {badges.map((d) => <div key={d.id} className="w-[86px] text-center"><div className="flex justify-center"><BookmarkBadge def={d} unlocked size={92} /></div><p className="mt-2 text-[11.5px] font-semibold text-ink">{d.name}</p></div>)}
            </div>
          </div>
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {MORE.map(([t, d]) => (
              <div key={t} className="border-l-2 border-violet pl-4">
                <dt className="font-serif text-[16px] font-bold text-ink">{t}</dt>
                <dd className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
