"use client";

import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

/* ── Graphique évolution des notes ─────────────────────────────────── */
interface RatingPoint { page: number; rating: number }

function buildChartData(history: { page_at: number; rating: number }[], currentProgress: number): RatingPoint[] {
  if (!history.length) return [];
  const sorted = [...history].sort((a, b) => a.page_at - b.page_at);
  const firstRating = sorted[0].rating;
  const points: RatingPoint[] = [{ page: 0, rating: firstRating }];
  for (const h of sorted) {
    if (h.page_at <= currentProgress) {
      points.push({ page: h.page_at, rating: h.rating });
    }
  }
  const lastInRange = [...sorted].filter(h => h.page_at <= currentProgress).at(-1);
  const lastRating = lastInRange?.rating ?? firstRating;
  if (points[points.length - 1].page < currentProgress) {
    points.push({ page: currentProgress, rating: lastRating });
  }
  return points;
}

const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: RatingPoint }[] }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-xl border border-line bg-card px-2.5 py-1.5 shadow-sm">
      <p className="text-[10px] text-muted">p. {d.page}</p>
      <p className="font-serif text-[12px] font-semibold text-violet-deep">★ {Number(d.rating).toFixed(1)}/5</p>
    </div>
  );
};

export default function RatingEvolutionChart({ history, currentProgress, title = "Évolution de ta note" }: { history: { page_at: number; rating: number }[]; currentProgress: number; title?: string }) {
  if (!history.length) return null;

  const data = buildChartData(history, currentProgress);

  return (
    <div className="pt-1">
      {title && <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted">{title}</p>}
      <ResponsiveContainer width="100%" height={108}>
        <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -26 }}>
          <defs>
            <linearGradient id="ratingGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-violet)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-violet)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="page"
            type="number"
            domain={[0, currentProgress || "auto"]}
            tickCount={4}
            tickFormatter={(v: number) => `${v}`}
            tick={{ fontSize: 9, fill: "var(--color-muted)" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 5]}
            ticks={[1, 2, 3, 4, 5]}
            tick={{ fontSize: 9, fill: "var(--color-muted)" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: "var(--color-violet)", strokeWidth: 1, strokeDasharray: "4 2" }} />
          <Area
            type="monotone"
            dataKey="rating"
            stroke="var(--color-violet)"
            strokeWidth={1.5}
            fill="url(#ratingGrad)"
            dot={{ fill: "var(--color-violet)", r: 3, strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "var(--color-violet)", strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
