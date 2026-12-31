import { NextRequest, NextResponse } from "next/server";
import { buildWrappedYear, wrappedDb } from "../../../lib/wrappedYear.server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Le Wrapped de l'année du membre connecté (le sien uniquement). */
export async function GET(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { data: { user } } = await wrappedDb.auth.getUser(token);
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  let tz = req.nextUrl.searchParams.get("tz") || "Europe/Paris";
  try { new Intl.DateTimeFormat("fr", { timeZone: tz }); } catch { tz = "Europe/Paris"; }
  try {
    return NextResponse.json(await buildWrappedYear(user, tz), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[wrapped-year]", (e as Error).message);
    return NextResponse.json({ error: "Wrapped indisponible" }, { status: 500 });
  }
}
