"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Panel, Stat, Empty, Btn, Tabs } from "../ui";

type Q = { id: number; book_key: string; book_title: string; tier: number; question: string; options: string[]; answer: number; explanation: string | null };
type Missing = { key: string; title: string; author: string; readers: number; reading: number };
type Data = {
  stats: { books: number; covered: number; missing: number; questions: number };
  missing: Missing[];
  quizzes: { key: string; title: string; questions: Q[] }[];
};

const FORMAT = `[
  {
    "title": "Titre du livre",
    "tier": 50,
    "question": "La question ?",
    "options": ["Bonne réponse", "Choix 2", "Choix 3", "Choix 4"],
    "answer": 0,
    "explanation": "Pourquoi c'est la bonne réponse."
  }
]`;

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Une question : lecture, ou édition en place. */
function QuestionRow({ q, onChanged }: { q: Q; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [question, setQuestion] = useState(q.question);
  const [options, setOptions] = useState(q.options);
  const [answer, setAnswer] = useState(q.answer);
  const [explanation, setExplanation] = useState(q.explanation ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true); setErr(null);
    try {
      await adminJson("/api/admin/quiz", { method: "POST", body: JSON.stringify({ action: "update", id: q.id, question, options, answer, explanation }) });
      setEditing(false); onChanged();
    } catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); }
    setBusy(false);
  }
  async function remove() {
    if (!confirm("Supprimer cette question ?")) return;
    setBusy(true);
    try { await adminJson("/api/admin/quiz", { method: "POST", body: JSON.stringify({ action: "delete", id: q.id }) }); onChanged(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); setBusy(false); }
  }

  const field = "w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[13px] outline-none focus:border-violet";
  if (editing) {
    return (
      <li className="rounded-lg border border-violet/40 bg-paper p-3">
        <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">Palier {q.tier} %</div>
        <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} className={field} />
        <div className="mt-2 flex flex-col gap-1.5">
          {options.map((o, i) => (
            <label key={i} className="flex items-center gap-2">
              <input type="radio" name={`a${q.id}`} checked={answer === i} onChange={() => setAnswer(i)} aria-label={`Bonne réponse : choix ${i + 1}`} />
              <input value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} className={field} />
            </label>
          ))}
        </div>
        <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={2} placeholder="Explication" className={`${field} mt-2`} />
        {err && <p className="mt-2 text-[12px] text-danger">{err}</p>}
        <div className="mt-2 flex gap-2">
          <Btn tone="primary" small onClick={save} disabled={busy}>Enregistrer</Btn>
          <Btn small onClick={() => setEditing(false)} disabled={busy}>Annuler</Btn>
        </div>
      </li>
    );
  }
  return (
    <li className="rounded-lg border border-line bg-paper p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Palier {q.tier} %</div>
          <div className="mt-0.5 text-[13.5px] font-semibold">{q.question}</div>
          <ul className="mt-1.5 flex flex-col gap-0.5 text-[12.5px]">
            {q.options.map((o, i) => (
              <li key={i} className={i === q.answer ? "font-semibold text-success" : "text-ink-2"}>{i === q.answer ? "✓ " : "· "}{o}</li>
            ))}
          </ul>
          {q.explanation && <p className="mt-1.5 text-[12px] italic text-muted">{q.explanation}</p>}
          {err && <p className="mt-1 text-[12px] text-danger">{err}</p>}
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Btn small onClick={() => setEditing(true)} disabled={busy}>Modifier</Btn>
          <Btn small tone="danger" onClick={remove} disabled={busy}>Supprimer</Btn>
        </div>
      </div>
    </li>
  );
}

export default function AdminQuizPage() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"missing" | "import" | "questions">("missing");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [raw, setRaw] = useState("");
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(40);

  const load = useCallback(() => {
    adminJson<Data>("/api/admin/quiz").then(setData).catch((e) => setErr(e instanceof Error ? e.message : "Erreur"));
  }, []);
  useEffect(() => { load(); }, [load]);

  const flash = async (label: string, text: string) => {
    if (await copy(text)) { setCopied(label); setTimeout(() => setCopied(null), 2000); }
  };

  const copyRequest = (list: Missing[]) =>
    `Mets à jour le quiz de Swena (/quiz). Voici ${list.length} livre${list.length > 1 ? "s" : ""} sans question, ` +
    `les plus lus d'abord (en cours en premier) :\n` +
    list.map((m) => `- ${m.title} — ${m.author || "auteur inconnu"} (${m.readers} lecteur${m.readers > 1 ? "s" : ""}${m.reading ? `, ${m.reading} en cours` : ""})`).join("\n");

  async function runImport() {
    setBusy(true); setImportMsg(null);
    try {
      let items: unknown;
      try { items = JSON.parse(raw); } catch { throw new Error("Ce texte n'est pas du JSON valide : colle la liste telle que Claude te l'a donnée."); }
      const r = await adminJson<{ imported: number }>("/api/admin/quiz", { method: "POST", body: JSON.stringify({ action: "import", items }) });
      setImportMsg({ ok: true, text: `${r.imported} question${r.imported > 1 ? "s" : ""} enregistrée${r.imported > 1 ? "s" : ""}.` });
      setRaw(""); load();
    } catch (e) { setImportMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" }); }
    setBusy(false);
  }

  const quizzes = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (data?.quizzes ?? []).filter((q) => !t || q.title.toLowerCase().includes(t));
  }, [data, search]);

  if (err) return <Empty>{err}</Empty>;
  if (!data) return <div className="py-16 text-center text-sm text-muted">Chargement…</div>;
  const { stats } = data;
  const pct = stats.books ? Math.round((stats.covered / stats.books) * 100) : 0;

  return (
    <div>
      <PageTitle title="Quiz" hint="Les questions de lecture posées aux paliers 50 % et 100 %. Rien n'est inventé : chaque lot est vérifié avant d'entrer ici." />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Livres couverts" value={`${pct} %`} sub={`${stats.covered} sur ${stats.books}`} />
        <Stat label="Sans question" value={stats.missing} />
        <Stat label="Questions en base" value={stats.questions} />
        <Stat label="Livres avec quiz" value={data.quizzes.length} />
      </div>

      <Tabs value={tab} onChange={setTab} items={[
        { key: "missing", label: "À écrire", count: stats.missing },
        { key: "import", label: "Importer un lot" },
        { key: "questions", label: "En base", count: stats.questions },
      ]} />

      {tab === "missing" && (
        <div className="mt-4">
          <Panel
            title="Livres sans question"
            right={<Btn small tone="primary" onClick={() => flash("all", copyRequest(data.missing.slice(0, 40)))}>{copied === "all" ? "Copié" : "Copier la demande (40 premiers)"}</Btn>}
          >
            <p className="mb-3 text-[12.5px] text-muted">
              Copie la demande, colle-la à Claude : il rédige les questions des livres qu&apos;il connaît avec certitude. Tu récupères un lot à coller dans « Importer un lot ».
            </p>
            {data.missing.length === 0 ? <Empty>Tous les livres ont des questions.</Empty> : (
              <ul className="divide-y divide-line">
                {data.missing.slice(0, limit).map((m) => (
                  <li key={m.key} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold">{m.title}</div>
                      <div className="truncate text-[12px] text-muted">{m.author || "Auteur inconnu"} · {m.readers} lecteur{m.readers > 1 ? "s" : ""}{m.reading ? ` · ${m.reading} en cours` : ""}</div>
                    </div>
                    {m.reading > 0 && <span className="rounded-full bg-violet-soft px-2 py-0.5 text-[11px] font-semibold text-violet-deep">En cours</span>}
                    <Btn small onClick={() => flash(m.key, copyRequest([m]))}>{copied === m.key ? "Copié" : "Copier"}</Btn>
                  </li>
                ))}
              </ul>
            )}
            {data.missing.length > limit && (
              <div className="mt-3 text-center"><Btn small onClick={() => setLimit((l) => l + 40)}>Voir plus</Btn></div>
            )}
          </Panel>
        </div>
      )}

      {tab === "import" && (
        <div className="mt-4">
          <Panel title="Importer un lot de questions" right={<Btn small onClick={() => flash("fmt", FORMAT)}>{copied === "fmt" ? "Copié" : "Copier le format"}</Btn>}>
            <p className="mb-3 text-[12.5px] text-muted">
              Colle ici la liste JSON fournie par Claude. Chaque question a 4 choix, une bonne réponse (numéro de 0 à 3) et un palier (50 ou 100). Une question déjà en base pour le même livre et le même palier est remplacée.
            </p>
            <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={12} placeholder={FORMAT} spellCheck={false}
              className="w-full rounded-lg border border-line bg-paper p-3 font-mono text-[12px] outline-none focus:border-violet" />
            {importMsg && <p className={`mt-2 text-[13px] font-semibold ${importMsg.ok ? "text-success" : "text-danger"}`}>{importMsg.text}</p>}
            <div className="mt-3"><Btn tone="primary" onClick={runImport} disabled={busy || !raw.trim()}>{busy ? "Import…" : "Importer"}</Btn></div>
          </Panel>
        </div>
      )}

      {tab === "questions" && (
        <div className="mt-4 flex flex-col gap-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Chercher un livre…"
            className="w-full rounded-lg border border-line bg-card px-3 py-2 text-[13.5px] outline-none focus:border-violet" />
          {quizzes.length === 0 ? <Empty>Aucun livre.</Empty> : quizzes.slice(0, 60).map((g) => (
            <Panel key={g.key} title={g.title}>
              <ul className="flex flex-col gap-2">{g.questions.map((q) => <QuestionRow key={q.id} q={q} onChanged={load} />)}</ul>
            </Panel>
          ))}
          {quizzes.length > 60 && <p className="text-center text-[12.5px] text-muted">Affine la recherche pour voir les {quizzes.length - 60} autres livres.</p>}
        </div>
      )}
    </div>
  );
}
