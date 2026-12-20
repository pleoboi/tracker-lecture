// Rythme de lecture : à quelle heure et quel jour les membres enregistrent leurs logs (heure de Paris).
// Basé sur l'heure d'enregistrement du log : un log saisi après coup compte à l'heure de saisie.

const PARTS = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23", weekday: "short" });
const WD_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export type Rhythm = {
  hours: number[];
  weekdays: number[];
  /** Moyenne de logs par jour de la semaine (total du jour ÷ nombre de semaines couvertes). */
  weekdayAvg: number[];
  weeks: number;
  total: number;
};

export function rhythm(timestamps: string[]): Rhythm {
  const hours = Array(24).fill(0) as number[];
  const weekdays = Array(7).fill(0) as number[];
  let first = Infinity, last = -Infinity;
  for (const t of timestamps) {
    const d = new Date(t);
    const ms = d.getTime();
    if (Number.isNaN(ms)) continue;
    first = Math.min(first, ms);
    last = Math.max(last, ms);
    const parts = PARTS.formatToParts(d);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
    const wd = WD_INDEX[parts.find((p) => p.type === "weekday")?.value ?? "Mon"] ?? 0;
    hours[h]++;
    weekdays[wd]++;
  }
  const weeks = Number.isFinite(first) ? Math.max(1, Math.ceil((last - first + 1) / (7 * 86_400_000))) : 0;
  const weekdayAvg = weekdays.map((n) => (weeks ? Math.round((n / weeks) * 10) / 10 : 0));
  return { hours, weekdays, weekdayAvg, weeks, total: timestamps.length };
}
