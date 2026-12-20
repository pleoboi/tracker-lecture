"use client";

/** Petits éléments partagés par les pages de Swena Admin. */
import { CANONICAL_GENRES } from "../../lib/genres";

export function PageTitle({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
      </div>
      {right}
    </div>
  );
}

export function Panel({ title, right, children, className = "" }: { title?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-card p-4 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center gap-2">
          {title && <h2 className="flex-1 text-[13px] font-bold uppercase tracking-wide text-ink-2">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <div className="text-[12px] font-semibold text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{typeof value === "number" ? value.toLocaleString("fr-FR") : value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-muted">{sub}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number }[] }) {
  return (
    <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
      {items.map((it) => (
        <button
          key={it.key}
          onClick={() => onChange(it.key)}
          className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${value === it.key ? "border-violet bg-violet-soft text-violet-deep" : "border-line text-ink-2 hover:text-ink"}`}
        >
          {it.label}
          {it.count !== undefined && <span className="ml-1.5 tabular-nums opacity-70">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{children}</div>;
}

export function Btn({ children, onClick, tone = "default", disabled, small }: { children: React.ReactNode; onClick?: () => void; tone?: "default" | "primary" | "danger"; disabled?: boolean; small?: boolean }) {
  const t = tone === "primary" ? "bg-violet text-white border-violet" : tone === "danger" ? "border-danger/50 text-danger hover:bg-danger/10" : "border-line text-ink-2 hover:text-ink";
  return (
    <button onClick={onClick} disabled={disabled} className={`shrink-0 rounded-lg border font-semibold transition-colors disabled:opacity-40 ${small ? "px-2.5 py-1 text-[11.5px]" : "px-3 py-1.5 text-[12.5px]"} ${t}`}>
      {children}
    </button>
  );
}

/**
 * Choix des genres en touchant des pastilles : les genres retenus en haut (toucher pour retirer),
 * puis tous les autres (toucher pour ajouter). `suggested` : genres proposés, signalés d'un point.
 */
export function GenrePicker({ value, onChange, suggested = [] }: { value: string[]; onChange: (v: string[]) => void; suggested?: string[] }) {
  const rest = CANONICAL_GENRES.filter((g) => !value.includes(g));
  const sorted = [...rest.filter((g) => suggested.includes(g)), ...rest.filter((g) => !suggested.includes(g))];
  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Genres retenus</div>
        <div className="flex min-h-[30px] flex-wrap gap-1.5">
          {value.length === 0 && <span className="text-[12px] text-muted">Aucun : touche un genre ci-dessous pour l&apos;ajouter.</span>}
          {value.map((g) => (
            <button key={g} type="button" onClick={() => onChange(value.filter((x) => x !== g))}
              className="flex items-center gap-1 rounded-full border border-violet bg-violet-soft px-2.5 py-1 text-[12px] font-semibold text-violet-deep">
              {g}
              <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Ajouter</div>
        <div className="flex flex-wrap gap-1.5">
          {sorted.map((g) => (
            <button key={g} type="button" onClick={() => onChange([...value, g])}
              className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:border-violet hover:text-ink">
              {suggested.includes(g) && <span className="h-1.5 w-1.5 rounded-full bg-violet" aria-label="proposé" />}
              {g}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

const WD = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const WD_LONG = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** Barres simples, une seule série, valeur au survol (attribut title) et légende des pics. */
function Bars({ values, labels, every = 1, height = 72, tip }: { values: number[]; labels: string[]; every?: number; height?: number; tip?: (v: number, label: string) => string }) {
  const max = Math.max(1, ...values);
  return (
    <div>
      <div className="flex items-end gap-[2px]" style={{ height }} role="img" aria-label={values.map((v, i) => `${labels[i]} : ${v}`).join(", ")}>
        {values.map((v, i) => (
          <div key={i} title={tip ? tip(v, labels[i]) : `${labels[i]} : ${v} log${v > 1 ? "s" : ""}`} className="flex h-full flex-1 items-end">
            <div className="w-full rounded-t-[3px] bg-violet" style={{ height: v ? `${Math.max(4, (v / max) * 100)}%` : 2, opacity: v ? 1 : 0.2 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[9.5px] text-muted">
        {labels.map((l, i) => <span key={i} className="flex-1 text-center">{i % every === 0 ? l : ""}</span>)}
      </div>
    </div>
  );
}

/** Heures et jours où les logs sont enregistrés (heure de Paris). */
export function RhythmBlock({ title, r }: { title: string; r: { hours: number[]; weekdays: number[]; weekdayAvg: number[]; weeks: number; total: number } }) {
  const peakH = r.hours.indexOf(Math.max(...r.hours));
  const peakD = r.weekdays.indexOf(Math.max(...r.weekdays));
  const share = (from: number, to: number) => r.total ? Math.round((r.hours.slice(from, to).reduce((a, b) => a + b, 0) / r.total) * 100) : 0;
  return (
    <Panel title={title}>
      {r.total === 0 ? <p className="text-sm text-muted">Aucun log sur la période.</p> : (
        <div className="flex flex-col gap-4">
          <p className="text-[12.5px] text-ink-2">
            Pic vers <span className="font-bold text-ink">{peakH} h</span>, jour le plus actif : <span className="font-bold text-ink">{WD_LONG[peakD]}</span> ·
            matin {share(5, 12)} % · après-midi {share(12, 18)} % · soir {share(18, 24)} % · nuit {share(0, 5)} %
          </p>
          <Bars values={r.hours} labels={r.hours.map((_, i) => `${i}h`)} every={3} />
          <div>
            <div className="mb-1.5 text-[11.5px] text-muted">Moyenne par jour de la semaine, sur {r.weeks} semaine{r.weeks > 1 ? "s" : ""} ({r.total.toLocaleString("fr-FR")} logs)</div>
            <Bars values={r.weekdayAvg} labels={WD} height={56} tip={(v, l) => `${l} : ${v.toLocaleString("fr-FR")} log${v >= 2 ? "s" : ""} en moyenne`} />
            <div className="mt-1 flex gap-[2px] text-[10px] font-semibold tabular-nums text-ink-2">{r.weekdayAvg.map((v, i) => <span key={i} className="flex-1 text-center">{v.toLocaleString("fr-FR")}</span>)}</div>
          </div>
        </div>
      )}
    </Panel>
  );
}
