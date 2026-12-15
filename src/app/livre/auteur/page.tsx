"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AvatarImg, Cover } from "../../../components/ui";
import AddToLibraryModal, { type BookRef } from "../../../components/AddToLibraryModal";
import { useAuth } from "../../../lib/auth-context";
import { supabase } from "../../../lib/supabase";
import { fetchAuthorSwena, loadAuthorInfo, titleKey, type AuthorSwena } from "../../../lib/authors";
import type { AuthorInfo } from "../../../lib/authorTypes";
import { tomeLabel } from "../../../lib/series";

const STATUS_LABEL: Record<string, string> = {
  completed: "Lu",
  reading: "En cours",
  "to-read": "Envie de lire",
  abandoned: "Abandonné",
};

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const fmtDate = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const fmtNum = (n: number) => n.toLocaleString("fr-FR");
function age(birth: string, until?: string | null) {
  const b = new Date(birth + "T12:00:00"), e = until ? new Date(until + "T12:00:00") : new Date();
  let a = e.getFullYear() - b.getFullYear();
  if (e.getMonth() < b.getMonth() || (e.getMonth() === b.getMonth() && e.getDate() < b.getDate())) a--;
  return a;
}

function AuthorView() {
  const sp = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const nom = (sp.get("nom") ?? "").trim();
  const [swena, setSwena] = useState<AuthorSwena | null>(null);
  const [info, setInfo] = useState<AuthorInfo | null>(null);
  const [infoLoading, setInfoLoading] = useState(true);
  const [fan, setFan] = useState<{ id: string; name: string; avatar: string | null; count: number } | null>(null);
  const [adding, setAdding] = useState<BookRef | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);

  useEffect(() => {
    if (!nom) return;
    let off = false;
    fetchAuthorSwena(nom, user?.id).then((s) => { if (!off) setSwena(s); });
    return () => { off = true; };
  }, [nom, user?.id, reload]);

  useEffect(() => {
    if (!nom) return;
    let off = false;
    setInfoLoading(true);
    loadAuthorInfo(nom).then((d) => { if (!off) { setInfo(d); setInfoLoading(false); } });
    return () => { off = true; };
  }, [nom]);

  // Son plus grand fan sur Swena
  useEffect(() => {
    const top = swena?.topReader;
    if (!top) { setFan(null); return; }
    let off = false;
    supabase.from("user_profiles").select("id, display_name, avatar_url").eq("id", top.userId).maybeSingle()
      .then(({ data }) => {
        if (!off && data) setFan({ id: data.id, name: data.display_name || "Un membre", avatar: data.avatar_url ?? null, count: top.count });
      });
    return () => { off = true; };
  }, [swena?.topReader]);

  const books = swena?.books ?? null;

  // Bibliographie : sans les livres déjà sur Swena, ni leurs traductions
  const others = useMemo(() => {
    if (!info) return [];
    const onSwena = new Set((books ?? []).map((b) => titleKey(b.title)));
    return info.works
      .filter((w) => ![w.title, ...(w.aliases ?? [])].some((t) => onSwena.has(titleKey(t))))
      // les couvertures d'abord : l'étagère reste belle
      .sort((a, b) => Number(!!b.coverUrl) - Number(!!a.coverUrl))
      .slice(0, 24);
  }, [info, books]);

  // Titre français d'un livre enregistré sur Swena sous son titre anglais (« It Ends with Us » → « Jamais plus »)
  const frTitle = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of info?.works ?? []) for (const a of w.aliases ?? []) m.set(titleKey(a), w.title);
    return (t: string) => m.get(titleKey(t)) ?? t;
  }, [info]);

  const facts = info?.facts ?? {};
  const totalWorks = (books?.length ?? 0) + others.length;
  const myRead = swena?.myCompleted ?? 0;
  const firstPick = useMemo(() => {
    if (!books?.length) return null;
    return [...books].filter((b) => !b.myStatus).sort((a, b) => (b.avgRating ?? 0) * b.readers - (a.avgRating ?? 0) * a.readers)[0] ?? null;
  }, [books]);

  const lifeLine = (() => {
    if (!facts.birth) return null;
    if (facts.death) return `${fmtDate(facts.birth).replace(/^.* (\d{4})$/, "$1")} – ${fmtDate(facts.death).replace(/^.* (\d{4})$/, "$1")} · ${age(facts.birth, facts.death)} ans`;
    return `${fmtDate(facts.birth)}${facts.birthPlace ? `, ${facts.birthPlace}` : ""} · ${age(facts.birth)} ans`;
  })();

  if (!nom) return <p className="py-10 text-center text-sm text-muted">Auteur introuvable.</p>;

  return (
    <div className="animate-fadeIn flex flex-col gap-6 pt-4 pb-10">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          aria-label="Retour"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink"
        >
          ‹
        </button>
        <p className="text-[11px] font-bold uppercase tracking-wide text-violet-deep">Auteur</p>
      </header>

      {/* Identité */}
      <section className="flex items-start gap-4">
        {info?.photo && !photoBroken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.photo} alt={nom} onError={() => setPhotoBroken(true)} className="h-20 w-20 shrink-0 rounded-full border border-line object-cover object-top" />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-violet-soft font-serif text-2xl font-black text-violet-deep">
            {initials(nom)}
          </div>
        )}
        <div className="min-w-0 flex-1 pt-1">
          <h1 className="font-serif text-[26px] font-black leading-tight text-ink">{nom}</h1>
          {info?.description && <p className="mt-0.5 text-[13px] text-muted first-letter:uppercase">{info.description}</p>}
          {lifeLine && <p className="nums mt-1.5 text-[12px] text-ink-2">{lifeLine}</p>}
          {facts.pseudonym && <p className="mt-0.5 text-[12px] text-ink-2">Pseudonyme : <span className="font-semibold">{facts.pseudonym}</span></p>}
        </div>
      </section>

      {/* Bio */}
      {infoLoading ? (
        <div className="flex flex-col gap-2">
          <div className="h-3 w-full animate-pulse rounded bg-line" />
          <div className="h-3 w-11/12 animate-pulse rounded bg-line" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-line" />
        </div>
      ) : info?.bio ? (
        (() => {
          // premier paragraphe, le reste derrière « Voir plus »
          const paras = info.bio.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
          return (
            <section className="flex flex-col gap-3">
              {(bioOpen ? paras : paras.slice(0, 1)).map((t, i) => (
                <p key={i} className="text-[13.5px] leading-relaxed text-ink-2">{t}</p>
              ))}
              {paras.length > 1 && (
                <button type="button" onClick={() => setBioOpen((v) => !v)} className="self-start text-[12.5px] font-semibold text-violet-deep">
                  {bioOpen ? "Voir moins" : "Voir plus"}
                </button>
              )}
            </section>
          );
        })()
      ) : null}

      {/* En bref */}
      {swena && (books?.length ?? 0) > 0 && (
        <section className="grid grid-cols-3 gap-2">
          {[
            { v: fmtNum(books!.length), l: `livre${books!.length > 1 ? "s" : ""} sur Swena` },
            { v: fmtNum(swena.pages), l: "pages lues par les membres" },
            facts.adaptations?.length
              ? { v: String(facts.adaptations.length), l: `adaptation${facts.adaptations.length > 1 ? "s" : ""} à l'écran` }
              : { v: String(books!.reduce((s, b) => s + b.readers, 0)), l: "lectures sur Swena" },
          ].map((t) => (
            <div key={t.l} className="flex flex-col items-center rounded-2xl border border-line bg-card px-2 py-3 text-center">
              <span className="nums font-serif text-[22px] font-black leading-none text-violet-deep">{t.v}</span>
              <span className="mt-1.5 text-[10.5px] leading-tight text-muted">{t.l}</span>
            </div>
          ))}
        </section>
      )}

      {/* Ton parcours + son plus grand fan */}
      {user && swena && totalWorks > 0 && (
        <section className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13.5px] font-semibold text-ink">
              {myRead === 0 ? "Tu n'as encore rien lu de cet auteur" : `Tu as lu ${myRead} de ses ${Math.max(totalWorks, myRead)} livres`}
            </p>
            {myRead > 0 && <span className="nums text-[12px] font-bold text-violet-deep">{Math.round((myRead / Math.max(totalWorks, myRead)) * 100)} %</span>}
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-violet-soft">
            <div className="h-full rounded-full bg-violet transition-all" style={{ width: `${Math.min(100, (myRead / Math.max(totalWorks, 1)) * 100)}%` }} />
          </div>
          {firstPick && (
            <p className="mt-3 text-[12.5px] text-ink-2">
              {myRead === 0 ? "Par où commencer ? " : "Le prochain : "}
              <Link href={`/livre/${firstPick.id}`} className="font-semibold text-violet-deep">{firstPick.title}</Link>
              {firstPick.avgRating ? <span className="nums text-muted"> · {String(firstPick.avgRating).replace(".", ",")}/5 sur Swena</span> : null}
            </p>
          )}
          {fan && (
            <Link href={`/membre/${fan.id}`} className="mt-3.5 flex items-center gap-3 border-t border-line pt-3.5">
              <AvatarImg url={fan.avatar} name={fan.name} className="h-10 w-10" />
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-violet-deep">Son plus grand fan sur Swena</p>
                <p className="truncate text-[13px] text-ink">
                  {fan.id === user.id ? <span className="font-semibold">C&apos;est toi</span> : <span className="font-semibold">{fan.name}</span>}
                  <span className="text-muted"> · {fan.count} livres terminés</span>
                </p>
              </div>
            </Link>
          )}
        </section>
      )}

      {/* Sur Swena */}
      <section className="flex flex-col gap-3">
        <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">
          Sur Swena{books && books.length ? ` · ${books.length}` : ""}
        </h2>
        {books === null ? (
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[2/3] w-[104px] shrink-0 animate-pulse rounded-[3px] bg-line" />)}
          </div>
        ) : books.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-[13px] text-muted">
            Aucun membre n&apos;a encore lu cet auteur. Sois le premier !
          </p>
        ) : (
          <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {books.map((b) => (
              <Link key={b.id} href={`/livre/${b.id}`} className="flex w-[104px] shrink-0 snap-start flex-col gap-1.5">
                <div className="relative">
                  <Cover id={b.id} title={b.title} coverUrl={b.cover_url} className="aspect-[2/3] h-auto w-full" />
                  {b.myStatus && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-violet px-2 py-0.5 text-[9.5px] font-bold text-cream shadow">
                      {STATUS_LABEL[b.myStatus] ?? "Dans ma biblio"}
                    </span>
                  )}
                </div>
                <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight text-ink">{frTitle(b.title)}</span>
                <span className="nums -mt-1 truncate text-[10.5px] text-muted">
                  {[
                    tomeLabel(b.series_number) && b.series ? tomeLabel(b.series_number) : null,
                    `${b.readers} lecteur${b.readers > 1 ? "s" : ""}`,
                    b.avgRating ? `${String(b.avgRating).replace(".", ",")}/5` : null,
                  ].filter(Boolean).join(" · ")}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Bibliographie */}
      {(infoLoading || others.length > 0) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">
            Ses autres livres
          </h2>
          {infoLoading ? (
            <div className="flex gap-3 overflow-hidden">
              {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[2/3] w-[104px] shrink-0 animate-pulse rounded-[3px] bg-line/60" />)}
            </div>
          ) : (
            <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {others.map((w) => (
                <div key={w.key} className="flex w-[104px] shrink-0 snap-start flex-col gap-1.5">
                  <div className="relative">
                    <Cover id={0} title={w.title} coverUrl={w.coverUrl} className="aspect-[2/3] h-auto w-full" />
                    {user && (
                      <button
                        type="button"
                        aria-label={`Ajouter ${w.title}`}
                        onClick={() => setAdding({ title: w.title, author: nom, pages: 0, cover_url: w.coverUrl, published_year: w.year })}
                        className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-violet text-cream shadow-lg ring-2 ring-card transition-transform active:scale-90"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-4 w-4"><path d="M12 5v14M5 12h14" /></svg>
                      </button>
                    )}
                  </div>
                  <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight text-ink">{w.title}</span>
                  {w.year && <span className="nums -mt-1 text-[10.5px] text-muted">{w.year}</span>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* À l'écran */}
      {!!facts.adaptations?.length && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">Adapté à l&apos;écran</h2>
          <div className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-card">
            {facts.adaptations.slice(0, 8).map((a) => (
              <div key={a.title} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="truncate text-[13px] font-medium text-ink">{a.title}</span>
                {a.year && <span className="nums shrink-0 text-[12px] text-muted">{a.year}</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Récompenses */}
      {!!facts.awards?.length && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">Récompenses</h2>
          <div className="flex flex-wrap gap-1.5">
            {facts.awards.slice(0, 8).map((a) => (
              <span key={a} className="rounded-full border border-violet/30 bg-violet-soft px-3 py-1 text-[11.5px] font-medium text-violet-deep first-letter:uppercase">
                {a}
              </span>
            ))}
          </div>
        </section>
      )}

      <AddToLibraryModal
        open={!!adding}
        onClose={() => setAdding(null)}
        book={adding}
        onAdded={(msg) => {
          setAdding(null);
          setToast(msg);
          setReload((n) => n + 1);
          setTimeout(() => setToast(null), 3500);
        }}
      />

      {toast && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] left-1/2 z-[70] -translate-x-1/2 rounded-2xl bg-ink px-4 py-2.5 text-sm font-medium text-paper shadow-xl md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function AuthorPage() {
  return (
    <Suspense fallback={null}>
      <AuthorView />
    </Suspense>
  );
}
