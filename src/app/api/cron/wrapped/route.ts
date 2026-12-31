import { NextRequest, NextResponse } from "next/server";
import { sendPushToUser, adminSupabase } from "../../../../lib/push.server";
import { WRAPPED_YEAR, WRAPPED_YEAR_HOUR, WRAPPED_YEAR_PATH } from "../../../../lib/wrappedYear";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Heure locale du passage. Vercel lance la tâche à un moment quelconque de l'heure prévue : on raisonne sur
 * l'heure pleine, ainsi chaque fuseau n'est servi que par un seul des passages du 1er janvier.
 */
function isTime(now: Date, tz: string): boolean {
  const hour = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(hour).map((x) => [x.type, x.value]));
  return p.year === String(WRAPPED_YEAR + 1) && p.month === "01" && p.day === "01" && Number(p.hour) === WRAPPED_YEAR_HOUR;
}

/** A lu ou terminé quelque chose dans l'année : sinon son Wrapped serait vide. */
async function hasYear(userId: string): Promise<boolean> {
  const from = `${WRAPPED_YEAR}-01-01`;
  const to = `${WRAPPED_YEAR}-12-31`;
  const counts = await Promise.all([
    adminSupabase.from("reading_logs").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("date", from).lte("date", to),
    adminSupabase.from("manga_logs").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("date", from).lte("date", to),
    adminSupabase.from("books").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "completed").gte("date_read", from).lte("date_read", to),
  ]);
  return counts.some((c) => (c.count ?? 0) > 0);
}

/** 1er janvier, 9 h chez chacun : « Ton Wrapped est arrivé ». */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!process.env.CRON_SECRET || auth !== process.env.CRON_SECRET) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await adminSupabase.from("user_push_subscriptions").select("*").order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Fuseau du dernier appareil connu ; à défaut, l'heure de Paris
  const zones = new Map<string, string>();
  for (const s of (data ?? []) as { user_id: string; timezone?: string | null }[]) {
    if (s.timezone || !zones.has(s.user_id)) zones.set(s.user_id, s.timezone || "Europe/Paris");
  }
  const now = new Date();
  const due = [...zones].filter(([, tz]) => {
    try { return isTime(now, tz); } catch { return isTime(now, "Europe/Paris"); }
  }).map(([id]) => id);
  const ready = (await Promise.all(due.map(async (id) => ((await hasYear(id)) ? id : null)))).filter((x): x is string => !!x);
  const res = await Promise.all(ready.map((id) =>
    sendPushToUser(id, { title: `Ton Wrapped ${WRAPPED_YEAR} est arrivé`, body: "Bonne année ! Viens découvrir ton année de lecture.", url: WRAPPED_YEAR_PATH }, "reminders")
  ));
  return NextResponse.json({ due: due.length, ready: ready.length, sent: res.reduce((s, r) => s + r.sent, 0) });
}
