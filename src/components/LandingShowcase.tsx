// Aperçus de l'appli pour la page d'accueil visiteur : des écrans réalistes (exemple), pas des icônes.
// Les prénoms et chiffres des cartes sont des exemples ; les couvertures et citations viennent de Swena.
import Link from "next/link";
import type { CatalogBook } from "../lib/explore";
import type { PublicQuote } from "../lib/publicData.server";

const Cover = ({ book, className = "" }: { book?: CatalogBook; className?: string }) => (
  <span className={`block overflow-hidden rounded-[4px] bg-violet-soft ring-1 ring-line ${className}`}>
    {book?.cover
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={book.cover} alt={book.title} loading="lazy" className="h-full w-full object-cover" />
      : null}
  </span>
);

const card = "rounded-2xl border border-line bg-card shadow-[0_24px_50px_-28px_rgba(40,20,90,0.45)]";

function Block({ kicker, title, text, cta = "Créer mon compte", flip = false, children }: { kicker: string; title: React.ReactNode; text: string; cta?: string; flip?: boolean; children: React.ReactNode }) {
  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 py-14 md:grid-cols-2 md:gap-16 md:px-10 md:py-20">
      <div className={flip ? "md:order-2" : ""}>
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-violet-deep">{kicker}</p>
        <h2 className="mt-3 font-serif text-[28px] font-black leading-[1.12] text-ink md:text-[40px]">{title}</h2>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-2">{text}</p>
        <Link href="/register" className="mt-6 inline-block text-[14px] font-semibold text-violet-deep hover:underline">{cta} →</Link>
      </div>
      <div className={`relative ${flip ? "md:order-1" : ""}`}>{children}</div>
    </section>
  );
}

const fr = (n: number) => n.toLocaleString("fr-FR");

/** 1. Lecture en cours : progression, séance du jour, série. */
function Reading({ book }: { book?: CatalogBook }) {
  const week = [34, 52, 18, 61, 40, 74, 38]; // pages par jour
  const days = ["L", "M", "M", "J", "V", "S", "D"];
  const streak = [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  return (
    <div className="relative mx-auto h-[430px] w-full max-w-[460px]">
      <div className={`${card} absolute left-0 top-0 w-[82%] p-5`}>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">En cours</p>
        <div className="mt-3 flex gap-4">
          <Cover book={book} className="aspect-[2/3] w-[84px] shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 font-serif text-[16px] font-bold leading-tight text-ink">{book?.title ?? "Ton livre du moment"}</p>
            <p className="mt-0.5 truncate text-[12px] text-muted">{book?.author}</p>
            <p className="mt-4 text-[26px] font-black leading-none text-ink">63<span className="text-[14px] font-semibold text-muted"> %</span></p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-violet-soft"><div className="h-full w-[63%] rounded-full bg-violet" /></div>
            <p className="mt-1.5 text-[11.5px] text-muted">page 252 sur 400</p>
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-violet px-4 py-2.5 text-center text-[13px] font-semibold text-cream">Noter ma lecture</div>
      </div>

      <div className={`${card} absolute bottom-0 right-0 w-[60%] rotate-[2deg] p-4`}>
        <div className="flex items-baseline justify-between">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Cette semaine</p>
          <p className="text-[12px] font-semibold text-violet-deep">317 pages</p>
        </div>
        <div className="mt-3 flex items-end gap-2">
          {week.map((v, i) => (
            <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1.5">
              <div className="w-full rounded-[4px] bg-violet" style={{ height: Math.round(v * 0.95), opacity: i === 5 ? 1 : 0.55 }} />
              <span className="text-[9.5px] font-medium text-muted">{days[i]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className={`${card} absolute bottom-3 left-0 w-[38%] -rotate-[3deg] p-4`}>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Série</p>
        <p className="mt-1 text-[24px] font-black leading-none text-ink">12 <span className="text-[13px] font-semibold text-muted">jours</span></p>
        <div className="mt-3 grid grid-cols-7 gap-1">
          {streak.map((on, i) => <span key={i} className={`aspect-square rounded-[3px] ${on ? "bg-violet" : "bg-violet-soft"}`} />)}
        </div>
      </div>
    </div>
  );
}

/** 2. Statistiques de l'année. */
function Stats() {
  const months = [3, 5, 2, 6, 4, 7, 3, 5, 6, 2, 4, 3];
  const genres: [string, number][] = [["Thriller", 36], ["Roman", 27], ["Fantasy", 19], ["Histoire", 12]];
  return (
    <div className={`${card} mx-auto w-full max-w-[470px] p-6`}>
      <div className="flex items-baseline justify-between">
        <p className="font-serif text-[18px] font-bold text-ink">Ton année en lecture</p>
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">2026</span>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {[["34", "livres terminés"], ["11\u00a0240", "pages lues"], ["4,1", "note moyenne"]].map(([n, l]) => (
          <div key={l} className="rounded-xl bg-violet-soft/60 px-3 py-3">
            <p className="text-[22px] font-black leading-none text-ink">{n}</p>
            <p className="mt-1.5 text-[11px] leading-tight text-muted">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Livres terminés par mois</p>
      <div className="mt-2 flex h-[84px] items-end gap-1.5">
        {months.map((v, i) => <div key={i} className="flex-1 rounded-t-[4px] bg-violet" style={{ height: `${(v / 7) * 100}%`, opacity: 0.35 + (v / 7) * 0.65 }} />)}
      </div>
      <div className="mt-1 flex justify-between text-[9.5px] font-medium text-muted"><span>janv.</span><span>juin</span><span>déc.</span></div>
      <p className="mt-6 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Genres préférés</p>
      <ul className="mt-2.5 flex flex-col gap-2.5">
        {genres.map(([g, p]) => (
          <li key={g} className="flex items-center gap-3 text-[12.5px]">
            <span className="w-[68px] shrink-0 font-medium text-ink">{g}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-violet-soft"><span className="block h-full rounded-full bg-violet" style={{ width: `${p * 2.4}%` }} /></span>
            <span className="w-8 text-right text-muted">{p} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 3. Le club : fil d'activité et champion du jour. */
function Club({ books }: { books: CatalogBook[] }) {
  const feed = [
    { who: "Léa", what: "a terminé", note: "★★★★★", b: books[0] },
    { who: "Hugo", what: "a lu 48 pages de", note: "", b: books[1] },
    { who: "Inès", what: "a commencé", note: "", b: books[2] },
  ];
  return (
    <div className="relative mx-auto h-[470px] w-full max-w-[460px]">
      <div className={`${card} absolute left-0 top-0 w-[92%] p-5`}>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Activité de tes amis</p>
        <ul className="mt-3 flex flex-col divide-y divide-line/70">
          {feed.map((f) => (
            <li key={f.who} className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet text-[13px] font-bold text-cream">{f.who[0]}</span>
              <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-ink-2">
                <span className="font-semibold text-ink">{f.who}</span> {f.what} <span className="font-semibold text-ink">{f.b?.title}</span>
                {f.note && <span className="ml-1 text-violet">{f.note}</span>}
              </p>
              <Cover book={f.b} className="aspect-[2/3] w-9 shrink-0" />
            </li>
          ))}
        </ul>
      </div>
      <div className={`${card} absolute bottom-0 right-0 w-[62%] rotate-[2deg] p-4`}>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">Champion du jour</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet text-[15px] font-bold text-cream">C</span>
          <div>
            <p className="text-[14px] font-bold text-ink">Camille</p>
            <p className="text-[12px] text-muted">64 pages aujourd&apos;hui</p>
          </div>
        </div>
        <div className="mt-4 flex items-end gap-1.5">
          {[["2", 56], ["1", 80], ["3", 40]].map(([r, h]) => (
            <div key={r} className="flex flex-1 items-end justify-center rounded-t-[6px] bg-violet-soft pb-1.5 text-[12px] font-bold text-violet-deep" style={{ height: Number(h) }}>{r}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 4. Citations : celles que les membres ont rendues publiques (sans leur nom). */
function Quotes({ quotes }: { quotes: PublicQuote[] }) {
  const tilt = ["-rotate-[1.5deg]", "rotate-[1deg] md:translate-x-6", "-rotate-[0.5deg] md:-translate-x-2"];
  return (
    <div className="mx-auto flex w-full max-w-[470px] flex-col gap-4">
      {quotes.map((q, i) => (
        <figure key={q.id} className={`${card} ${tilt[i % 3]} p-6`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5 text-violet" fill="currentColor" aria-hidden><path d="M7.2 6C4.9 7.2 3.5 9.4 3.5 12.300V18h6v-6H6.600c.1-1.8 1.1-3.1 2.6-3.800L7.2 6zm9.5 0c-2.3 1.2-3.7 3.4-3.7 6.300V18h6v-6h-2.900c.1-1.8 1.1-3.1 2.6-3.800L16.7 6z" /></svg>
          <blockquote className="mt-2 font-serif text-[16.5px] leading-relaxed text-ink">{q.body}</blockquote>
          <figcaption className="mt-4 flex items-center gap-3 border-t border-line/70 pt-3 text-[12px] text-muted">
            {q.cover
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={q.cover} alt="" className="h-10 w-7 rounded-[3px] object-cover ring-1 ring-line" />
              : null}
            <span className="min-w-0"><span className="block truncate font-semibold text-ink">{q.book}</span>{q.author ? `${q.author}` : ""}{q.page ? ` · p. ${q.page}` : ""}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export default function LandingShowcase({ books, quotes }: { books: CatalogBook[]; quotes: PublicQuote[] }) {
  return (
    <>
      <Block kicker="Ta lecture" title={<>Chaque session compte,<br />chaque page se voit.</>} text="Note où tu t'es arrêté, vois ta progression avancer et garde ta série de jours de lecture. Une minute après avoir refermé ton livre, c'est enregistré.">
        <Reading book={books[0]} />
      </Block>
      <Block flip kicker="Tes statistiques" title={<>Ton année de lecture,<br />en un coup d&apos;œil.</>} text="Livres terminés, pages, rythme mois par mois, genres préférés, note moyenne : tout se calcule tout seul, au fil de tes sessions. Et chaque année, ton récapitulatif.">
        <Stats />
      </Block>
      <Block kicker="Ton club" title={<>Lis avec tes amis,<br />pas seul dans ton coin.</>} text="Suis tes amis, vois ce qu'ils lisent, comparez vos pages et gagnez la place de champion du jour. Messages, clubs de lecture et défis sont déjà là.">
        <Club books={books.slice(1, 4)} />
      </Block>
      {quotes.length > 0 && (
        <Block flip kicker="Tes citations" title={<>Garde les phrases<br />qui t&apos;ont marqué.</>} text="Note un passage avec sa page, choisis de le garder pour toi ou de le partager. Les citations des membres se parcourent livre par livre." cta="Rejoindre Swena">
          <Quotes quotes={quotes} />
        </Block>
      )}
    </>
  );
}
