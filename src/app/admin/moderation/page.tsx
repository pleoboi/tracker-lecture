"use client";

import { useCallback, useEffect, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Tabs, Empty, Btn, fmtDate } from "../ui";

type Flag = { kind: "haine" | "insulte" | "menace"; term: string };
type TextItem = { source: string; label: string; id: string | number; text: string; user: string; userId: string; at: string; context: string | null; flags: Flag[] };
type Photo = { source: string; label: string; id: string | number; url: string; user: string; userId: string; at: string; spoiler?: boolean };
type Feedback = { id: string; kind: string; message: string; page: string | null; images: string[] | null; status: string; created_at: string; user: string };
type Tab = "flagged" | "recent" | "photos" | "feedback";

const KIND_LABEL: Record<Flag["kind"], string> = { haine: "Haine", insulte: "Insulte", menace: "Menace" };
const FB_LABEL: Record<string, string> = { bug: "Bug", idee: "Idée", retour: "Retour", jaime: "J'aime" };

function TextCard({ item, onDelete }: { item: TextItem; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const long = item.text.length > 280;
  return (
    <li className={`rounded-xl border bg-card p-3 ${item.flags.length ? "border-danger/50" : "border-line"}`}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
        <span className="font-semibold text-ink-2">{item.user}</span>
        <span>·</span><span>{item.label}</span>
        {item.context && <><span>·</span><span className="truncate">{item.context}</span></>}
        <span>·</span><span>{fmtDate(item.at)}</span>
      </div>
      <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{long && !open ? `${item.text.slice(0, 280)}…` : item.text}</p>
      {long && <button onClick={() => setOpen((o) => !o)} className="mt-1 text-[12px] font-semibold text-violet-deep">{open ? "Réduire" : "Tout lire"}</button>}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {item.flags.map((f) => (
          <span key={f.term} className="rounded-full bg-danger/15 px-2 py-0.5 text-[10.5px] font-semibold text-danger">{KIND_LABEL[f.kind]} : {f.term}</span>
        ))}
        <span className="flex-1" />
        <Btn small tone="danger" onClick={onDelete}>Supprimer</Btn>
      </div>
    </li>
  );
}

export default function AdminModeration() {
  const [tab, setTab] = useState<Tab>(() => {
    const t = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return t && ["flagged","recent","photos","feedback"].includes(t) ? (t as Tab) : "flagged";
  });
  const [texts, setTexts] = useState<{ flagged: TextItem[]; recent: TextItem[] } | null>(null);
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [feedback, setFeedback] = useState<Feedback[] | null>(null);
  const [view, setView] = useState<Photo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const load = useCallback((t: Tab) => {
    if ((t === "flagged" || t === "recent") && !texts) adminJson<{ flagged: TextItem[]; recent: TextItem[] }>("/api/admin/moderation?kind=texts").then(setTexts).catch((e: Error) => setErr(e.message));
    if (t === "photos" && !photos) adminJson<{ items: Photo[] }>("/api/admin/moderation?kind=photos").then((d) => setPhotos(d.items)).catch((e: Error) => setErr(e.message));
    if (t === "feedback" && !feedback) adminJson<{ items: Feedback[] }>("/api/admin/moderation?kind=feedback").then((d) => setFeedback(d.items)).catch((e: Error) => setErr(e.message));
  }, [texts, photos, feedback]);

  useEffect(() => { load(tab); }, [tab, load]);

  const removeText = async (it: TextItem) => {
    if (!confirm(`Supprimer ce texte de ${it.user} ? C'est définitif.`)) return;
    try {
      await adminJson("/api/admin/moderation", { method: "DELETE", body: JSON.stringify({ source: it.source, id: it.id }) });
      const keep = (x: TextItem) => !(x.source === it.source && x.id === it.id);
      setTexts((t) => t && { flagged: t.flagged.filter(keep), recent: t.recent.filter(keep) });
      flash("Texte supprimé");
    } catch (e) { flash((e as Error).message); }
  };

  const removePhoto = async (p: Photo) => {
    if (!confirm(`Supprimer cette image (${p.label.toLowerCase()} de ${p.user}) ? C'est définitif.`)) return;
    try {
      await adminJson("/api/admin/moderation", { method: "DELETE", body: JSON.stringify({ source: p.source, id: p.id }) });
      setPhotos((l) => (l ?? []).filter((x) => !(x.source === p.source && x.id === p.id)));
      setView(null);
      flash("Image supprimée");
    } catch (e) { flash((e as Error).message); }
  };

  const setFbStatus = async (f: Feedback, status: "new" | "done") => {
    try {
      await adminJson("/api/admin/moderation", { method: "PATCH", body: JSON.stringify({ id: f.id, status }) });
      setFeedback((l) => (l ?? []).map((x) => (x.id === f.id ? { ...x, status } : x)));
    } catch (e) { flash((e as Error).message); }
  };

  const loading = <div className="py-16 text-center text-sm text-muted">Chargement…</div>;
  const openFb = feedback?.filter((f) => f.status !== "done" && f.status !== "discarded") ?? [];

  return (
    <div>
      <PageTitle title="Modération" hint="Textes publics, images et retours des membres. Les messages privés ne sont jamais affichés." />
      <Tabs
        value={tab}
        onChange={(t) => { setErr(null); setTab(t); }}
        items={[
          { key: "flagged", label: "Signalés", count: texts?.flagged.length },
          { key: "recent", label: "Textes récents" },
          { key: "photos", label: "Images", count: photos?.length },
          { key: "feedback", label: "Retours", count: feedback ? openFb.length : undefined },
        ]}
      />
      {err && <Empty>{err}</Empty>}

      {(tab === "flagged" || tab === "recent") && (!texts ? loading : (() => {
        const list = tab === "flagged" ? texts.flagged : texts.recent;
        if (!list.length) return <Empty>{tab === "flagged" ? "Aucun propos haineux ou injurieux repéré." : "Aucun texte."}</Empty>;
        return (
          <>
            {tab === "flagged" && <p className="mb-3 text-[12px] text-muted">Repérage automatique par liste de termes : vérifie le contexte avant de supprimer (un avis peut citer un livre).</p>}
            <ul className="flex flex-col gap-2">{list.map((it) => <TextCard key={`${it.source}-${it.id}`} item={it} onDelete={() => removeText(it)} />)}</ul>
          </>
        );
      })())}

      {tab === "photos" && (!photos ? loading : photos.length === 0 ? <Empty>Aucune image.</Empty> : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {photos.map((p) => (
            <li key={`${p.source}-${p.id}`}>
              <button onClick={() => setView(p)} className="group relative block aspect-square w-full overflow-hidden rounded-lg border border-line bg-input">
                <img src={p.url} alt="" loading="lazy" referrerPolicy="no-referrer" className={`h-full w-full object-cover ${p.spoiler ? "blur-md" : ""}`} />
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1.5 py-1 text-left text-[10px] font-semibold text-white">{p.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ))}

      {tab === "feedback" && (!feedback ? loading : feedback.length === 0 ? <Empty>Aucun retour.</Empty> : (
        <ul className="flex flex-col gap-2">
          {feedback.map((f) => (
            <li key={f.id} className={`rounded-xl border border-line bg-card p-3 ${f.status === "done" ? "opacity-55" : ""}`}>
              <div className="mb-1.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted">
                <span className="rounded-full bg-violet-soft px-2 py-0.5 font-semibold text-violet-deep">{FB_LABEL[f.kind] ?? f.kind}</span>
                <span className="font-semibold text-ink-2">{f.user}</span><span>·</span><span>{fmtDate(f.created_at)}</span>
                {f.page && <><span>·</span><span className="truncate">{f.page}</span></>}
              </div>
              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{f.message}</p>
              {!!f.images?.length && (
                <div className="mt-2 flex gap-1.5">{f.images.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="h-16 w-16 rounded-md object-cover" /></a>)}</div>
              )}
              <div className="mt-2.5 flex justify-end">
                {f.status === "done" ? <Btn small onClick={() => setFbStatus(f, "new")}>Rouvrir</Btn> : <Btn small tone="primary" onClick={() => setFbStatus(f, "done")}>Marquer comme traité</Btn>}
              </div>
            </li>
          ))}
        </ul>
      ))}

      {view && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4" onClick={() => setView(null)}>
          <img src={view.url} alt="" referrerPolicy="no-referrer" className="max-h-[70dvh] max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          <div className="text-center text-[13px] text-white/80">{view.label} · {view.user} · {fmtDate(view.at)}{view.spoiler ? " · marquée spoil" : ""}</div>
          <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
            <Btn onClick={() => setView(null)}>Fermer</Btn>
            <Btn tone="danger" onClick={() => removePhoto(view)}>Supprimer l&apos;image</Btn>
          </div>
        </div>
      )}

      {toast && <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper shadow-lg md:bottom-8">{toast}</div>}
    </div>
  );
}
