"use client";

import { useEffect, useRef, useState } from "react";
import type { WrappedYearData } from "../../lib/wrappedYear";
import { LogoLockup } from "../SwenaLogo";

export type YearSlide = {
  key: string;
  render: () => React.ReactNode;
  /** Fond illustré (public/wrapped/N.webp). */
  art?: string;
  dark?: boolean;
  manga?: boolean;
  bg?: string;
  /** Secondes à l'écran. */
  dur?: number;
  final?: boolean;
};

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const SHORT = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
export const nb = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const pl = (n: number, one: string, many = `${one}s`) => (n > 1 ? many : one);
const day = (iso: string) => { const d = Number(iso.slice(8, 10)); return `${d === 1 ? "1er" : d} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`; };
const rank = (n: number) => (n === 1 ? "1er" : `${n}e`);
const inMonth = (m: number) => `en ${MONTHS[m - 1]}`;

/** Les couvertures passent par notre serveur : sans ça, l'image partagée ne pourrait pas les contenir. */
export const viaProxy = (url: string) => (url.startsWith("/") ? url : `/api/image-proxy?url=${encodeURIComponent(url)}`);

function Img({ src, title, className = "", style }: { src: string | null; title: string; className?: string; style?: React.CSSProperties }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <span className={`wy-cov none ${className}`} style={style}>{title.slice(0, 40)}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={viaProxy(src)} alt="" draggable={false} onError={() => setBroken(true)} className={`wy-cov ${className}`} style={style} />;
}

function Count({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, t - t0) / 1500);
      // Pendant la création de l'image partagée, le nombre reste sur sa valeur finale
      if (ref.current && !ref.current.closest(".snap")) ref.current.textContent = nb(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <span ref={ref} data-count={to}>0</span>;
}

const Stars = ({ r }: { r: number }) => <span className="wy-stars" style={{ "--r": r } as React.CSSProperties}>★★★★★<i>★★★★★</i></span>;
const delay = (s: number) => ({ animationDelay: `${s}s` });

function Curve({ months }: { months: { month: number; pages: number }[] }) {
  const max = Math.max(...months.map((m) => m.pages), 1);
  const peak = months.findIndex((m) => m.pages === max);
  const step = months.length > 1 ? 272 / (months.length - 1) : 0;
  const pts = months.map((m, i) => [24 + i * step, 126 - (m.pages / max) * 95]);
  const d = pts.slice(1).reduce((s, [x, y], i) => { const [px, py] = pts[i]; const mx = (px + x) / 2; return `${s} C${mx} ${py} ${mx} ${y} ${x} ${y}`; }, `M${pts[0][0]} ${pts[0][1]}`);
  return (
    <svg className="wy-ln" viewBox="0 0 320 168" aria-hidden>
      {[30, 70, 110].map((y) => <line key={y} x1="14" x2="306" y1={y} y2={y} className="gl" />)}
      <line x1="14" x2="306" y1="138" y2="138" className="ax" />
      <path className="l" d={d} />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === peak ? 6 : 3.5} className="pt" />)}
      <text x={Math.min(290, Math.max(34, pts[peak][0]))} y={pts[peak][1] - 14} textAnchor="middle" className="pv">{nb(max)}</text>
      {months.map((m, i) => (months.length <= 7 || i % 2 === 0) && <text key={m.month} x={pts[i][0]} y="156" textAnchor="middle" className="ml">{SHORT[m.month - 1]}</text>)}
    </svg>
  );
}

function Donut({ genres, count }: { genres: { name: string; pct: number }[]; count: number }) {
  const cols = ["#5A1DCA", "#723FD1", "#AA8CE2", "#CABCE9", "#1C1720"];
  return (
    <div className="wy-dn">
      <svg viewBox="0 0 180 180" aria-hidden>
        <circle cx="90" cy="90" r="64" className="bg" />
        {genres.map((g, i) => {
          const before = genres.slice(0, i).reduce((s, x) => s + x.pct, 0);
          return <circle key={g.name} className="sg" cx="90" cy="90" r="64" stroke={cols[i]} strokeDasharray={`${Math.max(1, g.pct * 4.021 - (genres.length > 1 ? 4 : 0))} 410`} strokeDashoffset={-before * 4.021} style={delay(i * 0.15)} />;
        })}
        <text x="90" y="92" textAnchor="middle" className="n">{count}</text>
        <text x="90" y="110" textAnchor="middle" className="u">{count > 1 ? "GENRES" : "GENRE"}</text>
      </svg>
      <div className="lg">{genres.map((g, i) => <div key={g.name}><i style={{ background: cols[i] }} /><span>{g.name}</span><em>{g.pct} %</em></div>)}</div>
    </div>
  );
}

function Me({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="wy-me">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && !broken ? <img src={viaProxy(src)} alt="" onError={() => setBroken(true)} /> : <span>{name[0]?.toUpperCase()}</span>}
    </div>
  );
}

function BookCard({ d }: { d: WrappedYearData }) {
  const b = d.books!;
  const top = b.top.length ? b.top : b.covers.slice(0, 5);
  const main = b.finished > 0 ? { n: b.finished, u: `${pl(b.finished, "livre lu", "livres lus")} en ${d.year}` } : { n: b.pages, u: `pages lues en ${d.year}` };
  const stats = [[b.finished > 0 ? b.pages : 0, "pages"], [b.days, pl(b.days, "jour")], [b.genreCount, pl(b.genreCount, "genre")]].filter(([n]) => (n as number) > 0);
  const tags = [b.genres[0]?.name, b.author?.name, b.rank && b.rank <= 3 && b.readers >= 6 ? `${rank(b.rank)} lecteur de Swena` : null].filter(Boolean);
  return (
    <div className="wy-card">
      <div className="wy-art" style={{ backgroundImage: "url(/wrapped/4.webp)" }} />
      <div className="wy-post">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="wy-logo sm" src="/wrapped/wrapped.webp" alt="Wrapped" />
        <Me src={d.avatar} name={d.name} />
        <h3 className="mid one">{d.name}</h3>
        <div className="mid"><div className="big" style={main.n > 9999 ? { fontSize: 64 } : undefined}><Count to={main.n} /></div><div className="uni">{main.u}</div></div>
        {top.length > 0 && <div className="wy-mini">{top.map((x, i) => <div key={i}><Img src={x.cover} title={x.title} />{b.top.length > 1 && <span>{i + 1}</span>}</div>)}</div>}
        {stats.length > 0 && <div className="wy-st">{stats.map(([n, l]) => <div key={l}><b>{nb(n as number)}</b><span>{l}</span></div>)}</div>}
        {tags.length > 0 && <div className="wy-tags">{tags.map((t) => <span key={t as string}>{t}</span>)}</div>}
        <LogoLockup mono className="wy-foot" />
      </div>
    </div>
  );
}

function MangaCard({ d }: { d: WrappedYearData }) {
  const m = d.manga!;
  const main = m.chapters ? { n: m.chapters, u: pl(m.chapters, "chapitre lu", "chapitres lus") } : { n: m.volumes, u: pl(m.volumes, "tome lu", "tomes lus") };
  const stats = [[m.chapters ? m.volumes : 0, pl(m.volumes, "tome")], [m.series, pl(m.series, "série")], [m.finished, pl(m.finished, "terminée")], [m.finished ? 0 : m.days, pl(m.days, "jour")]].filter(([n]) => (n as number) > 0);
  return (
    <div className="wy-card m">
      <div className="wy-dots" />
      <div className="wy-post">
        <div className="mid k w">Wrapped {d.year} · Manga</div>
        <Me src={d.mangaAvatar ?? d.avatar} name={d.name} />
        <h3 className="mid one">{d.name}</h3>
        <div className="mid"><div className="big" style={{ textShadow: "5px 5px 0 #e11d2e" }}><Count to={main.n} /></div><div className="uni" style={{ marginTop: 8 }}>{main.u} en {d.year}</div></div>
        <div className="wy-mini">{m.top.map((x, i) => <div key={i}><Img src={x.cover} title={x.title} /><span>{i + 1}</span></div>)}</div>
        <div className="wy-st">{stats.map(([n, l]) => <div key={l}><b>{nb(n as number)}</b><span>{l}</span></div>)}</div>
        <div className="wy-tags">{[m.demographics[0]?.label, m.genres[0], m.characters[0]?.name].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</div>
        <LogoLockup mono className="wy-foot" />
      </div>
    </div>
  );
}

/** Les écrans, dans l'ordre de la maquette. Un écran sans matière (pas de note, pas de genre…) n'apparaît pas. */
export function buildSlides(d: WrappedYearData, onCard: (i: number) => void): YearSlide[] {
  const { books: b, manga: m } = d;
  const S: YearSlide[] = [];
  const first = d.name.split(" ")[0];

  S.push({
    key: "debut", ...(b ? { art: "1" } : { manga: true, bg: "linear-gradient(165deg,#3a0a10,#0d0d0f 70%)" }),
    render: () => (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="wy-logo wy-in" src="/wrapped/wrapped.webp" alt="Swena Wrapped" />
        <div className="big wy-pop" style={{ fontSize: 118, marginTop: 4 }}>{d.year}</div>
        <h3 className="wy-in d2" style={{ fontSize: 30 }}>Ton année {b ? "en lecture" : "manga"}</h3>
        <p className="wy-in d3">{first}, voici tout ce que tu as lu cette année.</p>
      </>
    ),
  });
  const together = Math.max(1, Math.round((Date.UTC(d.year, 11, 31) - Date.parse(d.joined.date)) / 86_400_000) + 1);
  S.push({
    key: "arrivee", ...(b ? { art: "4" } : { manga: true, bg: "linear-gradient(165deg,#1a0508,#7d0f1c)" }),
    render: () => (
      <>
        <div className="k w wy-in">Depuis le début</div>
        <h3 className="wy-in d1" style={{ fontSize: 32 }}>Swena est né<br />en juillet {d.year}</h3>
        <p className="wy-in d2">Une petite app pour suivre ses lectures. {d.joined.early ? <>Toi, tu étais là <b>avant même le lancement</b>, dès le {day(d.joined.date)}.</> : <>Toi, tu nous as rejoints le <b>{day(d.joined.date)}</b>.</>}</p>
        <div className="big wy-pop d3" style={{ fontSize: 92 }}><Count to={together} /><span style={{ fontSize: 30, letterSpacing: "-.02em", marginLeft: 8 }}>{pl(together, "jour")}</span></div>
        <p className="wy-in d4">ensemble. Tu es le <b>{rank(d.joined.rank)} membre</b> de Swena. Merci d&apos;être là depuis le début.</p>
      </>
    ),
  });

  if (b) {
    const beaten = b.rank && b.readers >= 6 ? Math.round(((b.readers - b.rank) / (b.readers - 1)) * 100) : 0;
    S.push({
      key: "pages", art: "5",
      render: () => (
        <>
          <div className="k wy-in">{b.pages ? "Pages lues" : "Livres terminés"}</div>
          <div className="big wy-pop" style={{ fontSize: 84 }}><Count to={b.pages || b.finished} /></div>
          {b.pages > 0 && b.finished > 0 && <h3 className="wy-in d2">et {b.finished} {pl(b.finished, "livre terminé", "livres terminés")}</h3>}
          {b.covers.length > 0 && <div className="wy-grid">{b.covers.map((c, i) => <Img key={i} src={c.cover} title={c.title} style={delay(0.5 + i * 0.08)} />)}</div>}
          {beaten >= 50 && <p className="wy-in d4">{b.rank === 1 ? <>Personne n&apos;a noté <b>plus de pages que toi</b> sur Swena.</> : <>Plus que <b>{beaten} %</b> des lecteurs de Swena.</>}</p>}
        </>
      ),
    });
    if (b.hours) {
      const h = b.hours;
      const max = Math.max(...h.counts);
      const when = h.peak < 5 ? "la nuit" : h.peak < 12 ? "le matin" : h.peak < 14 ? "le midi" : h.peak < 18 ? "l'après-midi" : "le soir";
      S.push({
        key: "heures", art: "4",
        render: () => (
          <>
            <div className="k wy-in">Ton rituel</div>
            <h3 className="wy-in d1">Tu notes tes lectures {when}</h3>
            <div className="wy-hrs">{h.counts.map((v, i) => <i key={i} className={v >= max * 0.75 ? "hot" : ""} style={{ "--h": `${Math.max(3, (v / max) * 100)}%`, ...delay(0.25 + i * 0.035) } as React.CSSProperties} />)}</div>
            <div className="wy-ax"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>
            <p className="wy-in d3">C&apos;est vers <b>{h.peak} h</b> que tu enregistres le plus de sessions.{h.evening >= 30 && ` ${h.evening} % après 20 h.`}</p>
          </>
        ),
      });
    }
    if (b.days > 1) {
      const cols = Math.ceil(b.heat.levels.length / 7);
      const since = Number(b.heat.start.slice(5, 7));
      S.push({
        key: "jours", art: "6", dark: true,
        render: () => (
          <>
            <div className="k wy-in">Ta régularité</div>
            <div className="big wy-pop" style={{ fontSize: 104 }}><Count to={b.days} /></div>
            <h3 className="wy-in d1" style={{ fontSize: 24 }}>jours de lecture depuis {MONTHS[since - 1]}</h3>
            <div className="wy-hm" style={{ gridTemplateColumns: `repeat(${cols},1fr)`, gap: cols > 30 ? 1.5 : 3 }}>
              {[...b.heat.levels].map((v, i) => <i key={i} style={{ opacity: [0.1, 0.32, 0.62, 1][Number(v)], ...delay(0.3 + Math.floor(i / 7) * (1 / cols)) }} />)}
            </div>
            <div className="wy-leg"><span>Moins</span>{[0.1, 0.32, 0.62, 1].map((o) => <i key={o} style={{ opacity: o }} />)}<span>Plus</span></div>
            {b.streak && <p className="wy-in d3">Ta plus longue série : <b>{b.streak.days} jours d&apos;affilée</b>, {inMonth(b.streak.month)}.</p>}
          </>
        ),
      });
    }
    const active = b.months.filter((x) => x.pages > 0);
    if (active.length > 1) {
      const peak = [...b.months].sort((x, y) => y.pages - x.pages)[0];
      const name = MONTHS[peak.month - 1];
      S.push({
        key: "mois", art: "5",
        render: () => (
          <>
            <div className="k wy-in">Mois par mois</div>
            <h3 className="wy-in d1">{name[0].toUpperCase() + name.slice(1)}, ton mois record</h3>
            <Curve months={b.months} />
            <p className="wy-in d3">Tu as lu <b>{nb(peak.pages)} pages</b> {inMonth(peak.month)}, ton record de l&apos;année.</p>
          </>
        ),
      });
    }
    if (b.genres.length) {
      S.push({
        key: "genres", art: "7", dark: true,
        render: () => (
          <>
            <div className="k wy-in">Tes genres</div>
            <h3 className="wy-in d1">Ton genre de l&apos;année : {b.genres[0].name}</h3>
            <Donut genres={b.genres} count={b.genreCount} />
            {b.genreCount > 1 && <p className="wy-in d3">{b.genreCount} genres explorés cette année{b.genreCount > b.genres.length ? `, voici tes ${b.genres.length} premiers` : ""}.</p>}
          </>
        ),
      });
    }
    if (b.top.length > 2) {
      const n = b.top.length;
      S.push({
        key: "top", art: "4", dur: 9,
        render: () => (
          <>
            <div className="k wy-in">Tes livres de l&apos;année</div>
            <h3 className="wy-in d1">Ton top {n}</h3>
            <div className="wy-rk">
              {b.top.slice(1).reverse().map((t, i) => (
                <div key={i} className="rw" style={delay(0.35 + i * 0.3)}><span className="n">{n - i}</span><Img src={t.cover} title={t.title} /><div className="t"><b className="clamp">{t.title}</b><span className="one">{t.author}</span><Stars r={t.rating} /></div></div>
              ))}
              <div className="rw" style={delay(0.35 + (n - 1) * 0.3)}><span className="n">1</span><div className="wy-myst"><Img src={b.top[0].cover} title="" /></div><div className="t"><b>Ton n°1 arrive juste après</b><span>Touche pour le découvrir</span></div></div>
            </div>
          </>
        ),
      });
    }
    if (b.best) {
      const t = b.best;
      S.push({
        key: "numero1", art: "1",
        render: () => (
          <>
            <div className="k wy-in mid">Ton livre {t.rating > 0 ? "n°1" : "de l'année"}</div>
            <Img src={t.cover} title={t.title} className="wy-hero" />
            <h3 className="wy-in d3 mid clamp" style={{ fontSize: 25 }}>{t.title}</h3>
            <p className="wy-in d3 mid">{t.author}</p>
            {t.rating > 0 && <div className="wy-in d3 mid" style={{ zoom: 1.6 }}><Stars r={t.rating} /></div>}
            {t.days > 1 && <p className="wy-in d4 mid">{t.days} jours passés avec lui.</p>}
          </>
        ),
      });
    }
    if (b.author) {
      const a = b.author;
      S.push({
        key: "auteur", art: "6", dark: true,
        render: () => (
          <>
            <div className="k wy-in">Auteur n°1</div>
            <h3 className="wy-in d1" style={{ fontSize: a.name.length > 20 ? 28 : 34 }}>{a.name}</h3>
            {a.covers.length > 0 && <div className="wy-fan">{a.covers.map((c, i) => <Img key={i} src={c.cover} title={c.title} style={{ "--r": `${(i - (a.covers.length - 1) / 2) * 11}deg`, ...delay(0.3 + i * 0.1) } as React.CSSProperties} />)}</div>}
            <div className="wy-why wy-in d2"><div><b>{a.count}</b><span>livres cette année</span></div>{a.pages > 0 && <div><b>{nb(a.pages)}</b><span>pages</span></div>}</div>
          </>
        ),
      });
    }
  }

  if (m) {
    if (b) {
      S.push({
        key: "manga", manga: true, bg: "#0b0b0d", dur: 4.5,
        render: () => (
          <>
            <div className="wy-speed" />
            <div className="wy-sfx wy-pop">ドン!!</div>
            <div className="k wy-in d1">Chapitre 2</div>
            <h3 className="wy-in d2" style={{ fontSize: 38 }}>Et côté manga ?</h3>
            <p className="wy-in d3">Passons à l&apos;encre.</p>
          </>
        ),
      });
    }
    const boxes = [[m.chapters, pl(m.chapters, "Chapitre lu", "Chapitres lus")], [m.volumes, pl(m.volumes, "Tome")], [m.series, pl(m.series, "Série")]].filter(([n]) => (n as number) > 0) as [number, string][];
    const perDay = m.chapters / m.days;
    S.push({
      key: "m-annee", manga: true, bg: "#0d0d0f",
      render: () => (
        <>
          <div className="wy-dots" />
          <div className="k wy-in">Ton année manga</div>
          <div className="wy-panels">{boxes.map(([n, l], i) => <div key={l} className={i === 0 ? "p1" : boxes.length === 2 ? "wide" : ""} style={delay(0.2 + i * 0.35)}><span className="l">{l}</span><b><Count to={n} /></b></div>)}</div>
          {perDay >= 1.5 && perDay <= 100 && <p className="wy-in d4">Soit <b>{Math.round(perDay)} chapitres</b> par jour de lecture, sur {m.days} {pl(m.days, "jour")}.</p>}
        </>
      ),
    });
    const w = (x: { chapters: number; volumes: number }) => x.chapters || x.volumes * 10;
    if (m.top.length > 1) {
      const max = Math.max(...m.top.map(w), 1);
      S.push({
        key: "m-series", manga: true, bg: "linear-gradient(165deg,#0d0d0f,#3a0a10)",
        render: () => (
          <>
            <div className="wy-dots" />
            <div className="k wy-in">Tes séries</div>
            <h3 className="wy-in d1">{m.top[0].title}, ta série de l&apos;année</h3>
            <div className="wy-rows">{m.top.map((s, i) => (
              <div key={i} className="rw" style={delay(0.3 + i * 0.18)}><span className="rk">{i + 1}</span><Img src={s.cover} title={s.title} /><div className="rb"><div className="rt"><b className="one">{s.title}</b><em>{s.chapters ? `${nb(s.chapters)} ch.` : `${s.volumes} ${pl(s.volumes, "tome")}`}</em></div><div className="trk"><i style={{ "--w": `${Math.max(4, (w(s) / max) * 100)}%`, ...delay(0.6 + i * 0.18) } as React.CSSProperties} /></div></div></div>
            ))}</div>
            {m.finished > 0 && <p className="wy-in d4"><b>{m.finished} {pl(m.finished, "série terminée", "séries terminées")}</b> cette année.</p>}
          </>
        ),
      });
    }
    if (m.demographics.length) {
      S.push({
        key: "m-style", manga: true, bg: "linear-gradient(160deg,#d71f2e,#2a0508)",
        render: () => (
          <>
            <div className="k w wy-in">Ton style</div>
            <h3 className="wy-in d1">{m.demographics[0].pct >= 60 ? `${m.demographics[0].label} jusqu'au bout des ongles` : `Plutôt ${m.demographics[0].label.toLowerCase()}, mais pas que`}</h3>
            <div className={`wy-mos n${m.demographics.length}`}>{m.demographics.map((x, i) => <div key={x.label} style={delay(0.3 + i * 0.3)}><Img src={x.cover} title="" /><b>{x.pct} %</b><span className="l">{x.label}</span></div>)}</div>
            {m.genres.length > 0 && <p className="wy-in d4">Ton genre n°1 : <b>{m.genres[0]}</b>{m.genres.length > 1 && `, devant ${m.genres.slice(1).join(" et ")}`}.</p>}
          </>
        ),
      });
    }
    if (m.record) {
      const r = m.record;
      S.push({
        key: "m-record", manga: true, bg: "#0d0d0f",
        render: () => (
          <>
            <div className="wy-speed" style={{ opacity: 0.25, animation: "none" }} />
            <div className="k wy-in">Ton record</div>
            <h3 className="wy-in d1">Le {day(r.date)}, tu as tout dévoré</h3>
            <div className="wy-in d2" style={{ display: "flex", alignItems: "flex-end", gap: 14 }}><div className="big" style={{ fontSize: 92 }}><Count to={r.amount} /></div><p style={{ fontWeight: 700, fontSize: 16, lineHeight: 1.15, paddingBottom: 8 }}>chapitres lus<br />en une seule journée</p></div>
            <div className="wy-stack">{r.around.map((x, i) => <i key={x.date} className={x.date === r.date ? "top" : ""} style={{ "--h": `${x.amount ? Math.max(5, (x.amount / r.amount) * 100) : 1.5}%`, ...delay(0.5 + i * 0.07) } as React.CSSProperties} />)}</div>
            <p className="wy-in d4">Une barre par jour, autour de ton record.</p>
          </>
        ),
      });
    }
    if (m.characters.length) {
      const [c, ...rest] = m.characters;
      S.push({
        key: "m-perso", manga: true, bg: "linear-gradient(160deg,#b3202a,#14060a)",
        render: () => (
          <>
            <div className="wy-rays" />
            <div className="k w wy-in mid">Ton personnage n°1</div>
            <Img src={c.image} title={c.name} className="wy-hero port" />
            <h3 className="wy-in d3 mid" style={{ fontSize: 30 }}>{c.name}</h3>
            <p className="wy-in d4 mid">{c.series}</p>
          </>
        ),
      });
      if (rest.length > 1) {
        S.push({
          key: "m-equipe", manga: true, bg: "linear-gradient(165deg,#1a0508,#7d0f1c)", dur: 8,
          render: () => (
            <>
              <div className="wy-dots" />
              <div className="k w wy-in">Ton top {m.characters.length} persos</div>
              <h3 className="wy-in d1">Ceux qui complètent ton équipe</h3>
              <div className="wy-team">{rest.map((x, i) => <div key={i} className="tm" style={delay(0.3 + i * 0.3)}><span className="n">{i + 2}</span><Img src={x.image} title={x.name} /><div className="t"><b className="one">{x.name}</b><span className="one">{x.series}</span></div></div>)}</div>
            </>
          ),
        });
      }
    }
    if (m.favorites.length && m.average) {
      S.push({
        key: "m-notes", manga: true, bg: "#0d0d0f",
        render: () => (
          <>
            <div className="wy-dots" />
            <div className="k wy-in">Tes coups de cœur</div>
            <div className="wy-fav wy-in d1">{m.favorites.map((x, i) => <div key={i}><Img src={x.cover} title={x.title} /><Stars r={x.rating} /></div>)}</div>
            <h3 className="wy-in d2" style={{ fontSize: 25 }}>Note moyenne : {m.average!.toFixed(1).replace(".", ",")} sur 5</h3>
          </>
        ),
      });
    }
  }

  if (b?.rank && b.readers >= 6 && b.rank <= b.readers / 2) {
    const { rank: place, readers } = b;
    S.push({
      key: "classement", art: "5",
      render: () => (
        <>
          <div className="k wy-in">Parmi les lecteurs de Swena</div>
          <div className="big wy-pop d1" style={{ fontSize: 96 }}>{place}<span style={{ fontSize: 44, letterSpacing: 0 }}>{place === 1 ? "er" : "e"}</span></div>
          <h3 className="wy-in d2" style={{ fontSize: 24 }}>sur {readers} lecteurs cette année</h3>
          <div className="wy-cr">{Array.from({ length: readers }, (_, i) => <i key={i} className={i === place - 1 ? "me" : ""} style={delay(0.3 + i * 0.03)} />)}</div>
          <p className="wy-in d4">{place === 1 ? "Personne n'a lu plus de pages que toi." : `Seulement ${place - 1} ${pl(place - 1, "personne a", "personnes ont")} lu plus de pages que toi.`}</p>
        </>
      ),
    });
  }

  S.push({
    key: "carte", final: true, manga: !b,
    render: () => (
      <div className="wy-car" onScroll={(e) => onCard(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {b && <BookCard d={d} />}
        {m && <MangaCard d={d} />}
      </div>
    ),
  });
  return S;
}

/** Toutes les images à charger avant le premier écran. */
export function slideImages(d: WrappedYearData): string[] {
  const { books: b, manga: m } = d;
  const urls = [
    ...(b ? [d.avatar, ...b.covers.map((c) => c.cover), ...b.top.map((c) => c.cover), b.best?.cover, ...(b.author?.covers ?? []).map((c) => c.cover)] : []),
    ...(m ? [d.mangaAvatar ?? d.avatar, ...m.top.map((c) => c.cover), ...m.demographics.map((c) => c.cover), ...m.favorites.map((c) => c.cover), ...m.characters.map((c) => c.image)] : []),
  ].filter((u): u is string => !!u);
  const art = ["wrapped", ...(b ? ["1", "4", "5", "6", "7"] : [])].map((k) => `/wrapped/${k}.webp`);
  return [...new Set([...art, ...urls.map(viaProxy)])];
}
