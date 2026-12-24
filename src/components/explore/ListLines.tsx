"use client";

// Lignes de listes façon Letterboxd : cinq couvertures qui se chevauchent, le titre, le nombre de livres.
import Link from "next/link";

export type StripCover = { url: string | null; title: string };

export function CoverStrip({ covers }: { covers: StripCover[] }) {
  const five = covers.slice(0, 5);
  return (
    <div className="flex shrink-0" style={{ width: 64 + (Math.max(five.length, 1) - 1) * 26 }}>
      {five.length === 0 && <div className="h-[96px] w-[64px] rounded-[3px] bg-card ring-1 ring-line" />}
      {five.map((c, i) => (
        <div key={i} className="relative h-[96px] w-[64px] shrink-0 overflow-hidden rounded-[3px] bg-card ring-1 ring-line" style={{ marginLeft: i === 0 ? 0 : -38, zIndex: 5 - i }}>
          {c.url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={c.url} alt="" className="h-full w-full object-cover" />
            : <span className="flex h-full items-center justify-center p-1 text-center text-[8px] font-semibold leading-tight text-muted">{c.title}</span>}
        </div>
      ))}
    </div>
  );
}

export function ListLine({ href, title, sub, covers }: { href: string; title: string; sub: string; covers: StripCover[] }) {
  return (
    <li className="border-b border-line/70 last:border-0">
      <Link href={href} className="flex items-center gap-4 py-4 transition-opacity active:opacity-70">
        <CoverStrip covers={covers} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[17px] font-bold leading-tight text-ink">{title}</p>
          <p className="mt-1 text-[12.5px] text-muted">{sub}</p>
        </div>
      </Link>
    </li>
  );
}
