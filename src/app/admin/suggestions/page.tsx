"use client";

import { useCallback, useEffect, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Tabs, Empty, Btn, fmtDate } from "../ui";

type Item = {
  id: number; kind: string; message: string; page: string | null; device: string | null;
  status: "new" | "done" | "discarded"; createdAt: string; user: string; avatar: string | null; images: string[];
};

const KIND: Record<string, { label: string; cls: string }> = {
  bug: { label: "Bug", cls: "bg-[#ffedd5] text-[#c2410c]" },
  idee: { label: "Idée", cls: "bg-violet-soft text-violet-deep" },
  retour: { label: "Remarque", cls: "bg-[#ccfbf1] text-[#0f766e]" },
  jaime: { label: "J'aime", cls: "bg-[#fce7f3] text-[#be185d]" },
};

/** « iPhone · Safari »… à partir de l'identifiant du navigateur. */
function device(ua: string | null) {
  if (!ua) return "";
  const os = /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return [os, br].filter(Boolean).join(" · ");
}

export default function AdminSuggestions() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"new" | "done" | "discarded">("new");
  const [kind, setKind] = useState<"all" | "bug" | "idee" | "retour" | "jaime">("all");
  const [zoom, setZoom] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [copiedImg, setCopiedImg] = useState<string | null>(null);

  /** Copie la capture elle-même (en PNG) pour la coller comme une image. */
  const copyImage = async (url: string) => {
    try {
      const blob = await (await fetch(url)).blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      const png = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("png"))), "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      setCopiedImg(url);
      setTimeout(() => setCopiedImg((u) => (u === url ? null : u)), 1800);
    } catch {
      setErr("Impossible de copier la capture : ouvre-la et fais un clic droit > Copier l'image.");
    }
  };

  /** Le message prêt à coller dans la conversation avec Claude. */
  const copy = async (it: Item) => {
    const k = KIND[it.kind] ?? KIND.retour;
    const lines = [
      `Suggestion Swena #${it.id}`,
      `Membre : ${it.user}`,
      `Type : ${k.label}`,
      `Date : ${fmtDate(it.createdAt)}`,
      it.page ? `Page : ${it.page}` : "",
      device(it.device) ? `Appareil : ${device(it.device)}` : "",
      "",
      it.message.trim(),
      ...(it.images.length ? ["", `Capture${it.images.length > 1 ? "s" : ""} :`, ...it.images] : []),
    ].filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== ""));
    const text = lines.join("\n");
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    setCopied(it.id);
    setTimeout(() => setCopied((c) => (c === it.id ? null : c)), 1800);
  };

  const load = useCallback(() => adminJson<{ items: Item[] }>("/api/admin/suggestions")
    .then((d) => setItems(d.items))
    .catch((e) => setErr(e instanceof Error ? e.message : "Erreur")), []);
  useEffect(() => { void load(); }, [load]);

  const setStatus = async (it: Item, status: "new" | "done" | "discarded") => {
    setItems((l) => (l ?? []).map((x) => (x.id === it.id ? { ...x, status } : x)));
    try {
      await adminJson("/api/admin/suggestions", { method: "PATCH", body: JSON.stringify({ id: it.id, status }) });
      window.dispatchEvent(new Event("swena-admin:suggestions"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      void load();
    }
  };

  const count = (s: "new" | "done" | "discarded") => (items ?? []).filter((i) => i.status === s).length;
  const shown = (items ?? []).filter((i) => i.status === tab && (kind === "all" || i.kind === kind));

  return (
    <div>
      <PageTitle title="Suggestions" hint="Bugs, idées et remarques envoyés par les membres depuis la boîte à idées. Tu es aussi alerté par une notification à chaque nouveau message." />
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      <Tabs value={tab} onChange={setTab} items={[
        { key: "new", label: "À traiter", count: items ? count("new") : undefined },
        { key: "done", label: "Traitées", count: items ? count("done") : undefined },
        { key: "discarded", label: "Jetées", count: items ? count("discarded") : undefined },
      ]} />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(["all", "bug", "idee", "retour", "jaime"] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${kind === k ? "border-ink bg-ink text-paper" : "border-line text-muted hover:text-ink"}`}>
            {k === "all" ? "Tout" : KIND[k].label}
          </button>
        ))}
      </div>

      {!items ? <div className="py-16 text-center text-sm text-muted">Chargement…</div> : shown.length === 0 ? (
        <Empty>{tab === "new" ? "Rien à traiter pour le moment." : tab === "done" ? "Aucune suggestion traitée." : "Rien dans la corbeille."}</Empty>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((it) => {
            const k = KIND[it.kind] ?? KIND.retour;
            return (
              <li key={it.id} className={`rounded-xl border border-line bg-card p-3.5 ${it.status !== "new" ? "opacity-60" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${k.cls}`}>{k.label}</span>
                  <span className="font-semibold text-ink-2">{it.user}</span>
                  <span>·</span><span>{fmtDate(it.createdAt)}</span>
                  {it.page && <><span>·</span><span className="truncate">{it.page}</span></>}
                  {device(it.device) && <><span>·</span><span>{device(it.device)}</span></>}
                </div>
                <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{it.message}</p>
                {it.images.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {it.images.map((u) => (
                      <div key={u} className="flex flex-col items-start gap-1">
                        <button onClick={() => setZoom(u)} className="overflow-hidden rounded-lg border border-line">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={u} alt="Capture jointe" className="h-20 w-20 object-cover" />
                        </button>
                        <button onClick={() => copyImage(u)} className="text-[11px] font-semibold text-violet-deep hover:underline">
                          {copiedImg === u ? "Image copiée" : "Copier l'image"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex justify-end gap-2">
                  <Btn small onClick={() => copy(it)}>{copied === it.id ? "Copié" : "Copier"}</Btn>
                  {it.status === "new" ? (
                    <>
                      <Btn small tone="danger" onClick={() => setStatus(it, "discarded")}>Jeter</Btn>
                      <Btn small tone="primary" onClick={() => setStatus(it, "done")}>Traité</Btn>
                    </>
                  ) : (
                    <Btn small onClick={() => setStatus(it, "new")}>{it.status === "discarded" ? "Récupérer" : "Rouvrir"}</Btn>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {zoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" className="max-h-[85dvh] max-w-full rounded-lg object-contain" />
        </div>
      )}
    </div>
  );
}
