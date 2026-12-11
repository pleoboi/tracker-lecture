import { NextRequest, NextResponse } from "next/server";
import { sendPushToUser, adminSupabase } from "../../../../lib/push.server";
import { usersWithUniverse } from "../../../../lib/universes.server";
import { computeStreaks } from "../../../../lib/mangaBadges";

/**
 * Rappel du soir pour garder la série de lecture : prévient seulement les membres qui ont une série en cours
 * d'au moins 2 jours et qui n'ont encore rien lu aujourd'hui. `?dry=1` compte sans envoyer.
 */

const MESSAGES = (n: number): string[] => [
  `Ta série de ${n} jours est en jeu. Quelques pages suffisent pour la garder.`,
  `${n} jours d'affilée, ne casse pas la série ce soir. Une page compte déjà.`,
  `Plus que quelques heures pour garder ta série de ${n} jours. Ton livre t'attend.`,
  `Tu es sur une série de ${n} jours. Ouvre ton livre avant minuit pour la prolonger.`,
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function parisToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization")?.replace("Bearer ", "") ?? req.nextUrl.searchParams.get("secret");
  if (auth !== process.env.CRON_SECRET) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dry = req.nextUrl.searchParams.get("dry") === "1";

  const { data: subs } = await adminSupabase.from("user_push_subscriptions").select("user_id");
  if (!subs?.length) return NextResponse.json({ sent: 0 });
  const userIds = await usersWithUniverse([...new Set((subs as { user_id: string }[]).map((s) => s.user_id))], "books");
  if (userIds.length === 0) return NextResponse.json({ sent: 0 });

  const today = parisToday();
  const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const datesByUser = new Map<string, string[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await adminSupabase
      .from("reading_logs")
      .select("user_id, date")
      .in("user_id", userIds)
      .gte("date", since)
      .range(from, from + 999);
    if (error || !data) break;
    for (const r of data as { user_id: string; date: string }[]) {
      const list = datesByUser.get(r.user_id) ?? [];
      list.push(r.date);
      datesByUser.set(r.user_id, list);
    }
    if (data.length < 1000) break;
  }

  const atRisk: { id: string; streak: number }[] = [];
  for (const id of userIds) {
    const { current, readToday } = computeStreaks(datesByUser.get(id) ?? [], today);
    if (!readToday && current >= 2) atRisk.push({ id, streak: current });
  }

  if (dry) return NextResponse.json({ dry: true, atRisk: atRisk.length, checked: userIds.length });

  await Promise.all(
    atRisk.map(({ id, streak }) => sendPushToUser(id, { title: "Swena", body: pick(MESSAGES(streak)), url: "/dashboard" }, "reminders")),
  );
  return NextResponse.json({ sent: atRisk.length });
}
