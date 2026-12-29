import { NextResponse } from "next/server";

/** Appelée après un renouvellement de session côté téléphone : le proxy repose le cookie avec sa durée longue. */
export async function GET() {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
