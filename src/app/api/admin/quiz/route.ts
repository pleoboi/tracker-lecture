import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, fetchAllRows } from "../../../../lib/adminAuth.server";
import { bookKey, QUIZ_TIERS } from "../../../../lib/quiz";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type QuizRow = { id: number; book_key: string; book_title: string; tier: number; question: string; options: string[]; answer: number; explanation: string | null };
type BookRow = { title: string; author: string | null; status: string };

/** Couverture du quiz : livres de la communauté sans question, et questions en base regroupées par livre. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;

  const [quiz, books] = await Promise.all([
    fetchAllRows<QuizRow>((a, b) => db.from("book_quiz").select("id, book_key, book_title, tier, question, options, answer, explanation").order("book_key").order("tier").range(a, b)),
    fetchAllRows<BookRow>((a, b) => db.from("books").select("title, author, status").in("status", ["reading", "completed"]).order("id").range(a, b)),
  ]);

  const have = new Set(quiz.map((q) => q.book_key));
  const miss = new Map<string, { key: string; title: string; author: string; readers: number; reading: number }>();
  const allKeys = new Set<string>();
  for (const b of books) {
    if (!b.title?.trim()) continue;
    const k = bookKey(b.title);
    allKeys.add(k);
    if (have.has(k)) continue;
    const m = miss.get(k) ?? { key: k, title: b.title, author: b.author ?? "", readers: 0, reading: 0 };
    m.readers++;
    if (b.status === "reading") m.reading++;
    miss.set(k, m);
  }
  const missing = [...miss.values()].sort((a, b) => b.reading - a.reading || b.readers - a.readers || a.title.localeCompare(b.title, "fr"));

  if (req.nextUrl.searchParams.get("count")) return NextResponse.json({ count: missing.length });

  const byBook = new Map<string, { key: string; title: string; questions: QuizRow[] }>();
  for (const q of quiz) {
    const g = byBook.get(q.book_key) ?? { key: q.book_key, title: q.book_title, questions: [] };
    g.questions.push(q);
    byBook.set(q.book_key, g);
  }
  return NextResponse.json({
    stats: { books: allKeys.size, covered: allKeys.size - missing.length, missing: missing.length, questions: quiz.length },
    missing: missing.slice(0, 400),
    quizzes: [...byBook.values()].sort((a, b) => a.title.localeCompare(b.title, "fr")),
  });
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

/** Vérifie une question : palier connu, 4 choix distincts, bonne réponse valide. */
function checkQuestion(q: { question?: unknown; options?: unknown; answer?: unknown; tier?: unknown; explanation?: unknown }, needTier: boolean) {
  const question = clean(q.question, 300);
  const options = Array.isArray(q.options) ? q.options.map((o) => clean(o, 160)) : [];
  const answer = Number(q.answer);
  const tier = Number(q.tier);
  if (question.length < 8) return "Question trop courte.";
  if (options.length !== 4 || options.some((o) => !o)) return "Il faut exactement 4 choix, aucun vide.";
  if (new Set(options.map((o) => o.toLowerCase())).size !== 4) return "Deux choix sont identiques.";
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return "La bonne réponse doit être un numéro de choix de 0 à 3.";
  if (needTier && !(QUIZ_TIERS as readonly number[]).includes(tier)) return `Le palier doit être ${QUIZ_TIERS.join(" ou ")}.`;
  return null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (body.action === "delete") {
    const id = Number(body.id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
    const { error } = await db.from("book_quiz").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update") {
    const id = Number(body.id);
    const err = checkQuestion(body, false);
    if (!Number.isInteger(id) || err) return NextResponse.json({ error: err ?? "Identifiant invalide" }, { status: 400 });
    const { error } = await db.from("book_quiz").update({
      question: clean(body.question, 300),
      options: (body.options as unknown[]).map((o) => clean(o, 160)),
      answer: Number(body.answer),
      explanation: clean(body.explanation, 500) || null,
    }).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // Import d'un lot : [{ title, tier, question, options: [4 choix], answer: 0-3, explanation }]
  if (body.action === "import") {
    const items = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : null;
    if (!items?.length || items.length > 400) return NextResponse.json({ error: "Colle une liste de 1 à 400 questions." }, { status: 400 });
    const rows = [];
    for (const [i, it] of items.entries()) {
      const title = clean(it.title, 200);
      const err = !title ? "Titre du livre manquant." : checkQuestion(it, true);
      if (err) return NextResponse.json({ error: `Question ${i + 1} (${title || "?"}) : ${err}` }, { status: 400 });
      rows.push({
        book_key: bookKey(title), book_title: title, tier: Number(it.tier), question: clean(it.question, 300),
        options: (it.options as unknown[]).map((o) => clean(o, 160)), answer: Number(it.answer), explanation: clean(it.explanation, 500) || null,
      });
    }
    const { error } = await db.from("book_quiz").upsert(rows, { onConflict: "book_key,tier" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, imported: rows.length });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
