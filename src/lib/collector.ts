import { BADGE_DEFS, type BadgeDef } from "./badges";
import { todayISO } from "./books";

/** Badges à date fixe : une seule journée par an pour les décrocher. */
const DAYS: { id: string; day: string; how: string }[] = [
  { id: "event-jan1", day: "01-01", how: "Lis au moins une page le 1er janvier" },
  { id: "event-feb14", day: "02-14", how: "Lis au moins une page le 14 février" },
  { id: "event-mar8", day: "03-08", how: "Lis au moins une page le 8 mars" },
  { id: "event-sep1", day: "09-01", how: "Lis au moins une page le 1er septembre" },
  { id: "event-oct31", day: "10-31", how: "Lis un thriller, un policier ou un livre d'horreur le 31 octobre" },
  { id: "event-dec31", day: "12-31", how: "Lis au moins une page le 31 décembre" },
];

export type Collector = { def: BadgeDef; how: string };

/** Badges collector à décrocher aujourd'hui et pas encore obtenus (presque toujours aucun). */
export function todayCollectors(unlocked: Set<string>, today = todayISO()): Collector[] {
  return DAYS.filter((d) => d.day === today.slice(5) && !unlocked.has(d.id)).flatMap(({ id, how }) => {
    const def = BADGE_DEFS.find((b) => b.id === id);
    return def ? [{ def, how }] : [];
  });
}
