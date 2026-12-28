import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MatchReport } from '../engine/types';

export function MatchAnalyticsCharts({ report, homeName, awayName }: { report: MatchReport; homeName: string; awayName: string }) {
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      {/* Shot Map SVG */}
      <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Shot Map & xG</h3>
          <span className="text-[11px] text-slate-500">Besar titik = nilai xG · Hijau = Gol</span>
        </div>
        <svg viewBox="0 0 100 62" className="w-full rounded-lg bg-[#14532d] border border-emerald-900/60">
          <rect x="2" y="2" width="96" height="58" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.4" />
          <line x1="50" y1="2" x2="50" y2="60" stroke="rgba(255,255,255,0.4)" strokeWidth="0.3" />
          <rect x="2" y="14" width="14" height="34" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.3" />
          <rect x="84" y="14" width="14" height="34" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.3" />
          {report.shotMap.map((s, idx) => {
            const cx = 2 + (s.x / 100) * 96;
            const cy = 2 + (s.y / 100) * 58;
            const r = Math.max(1.2, Math.min(3.8, 1 + s.xg * 4.5));
            const fill =
              s.outcome === 'goal'
                ? '#22c55e'
                : s.team === 'home'
                ? '#f8fafc'
                : '#38bdf8';
            return (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                fillOpacity={s.outcome === 'goal' ? 0.95 : 0.72}
                stroke={s.outcome === 'goal' ? '#fef08a' : '#0f172a'}
                strokeWidth={s.outcome === 'goal' ? 0.6 : 0.25}
              >
                <title>{`${s.minute}' ${s.playerName} (${s.outcome}) xG ${s.xg.toFixed(2)}`}</title>
              </circle>
            );
          })}
        </svg>
      </div>

      {/* Cumulative xG Timeline */}
      <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
        <h3 className="text-sm font-semibold">Linimasa xG Kumulatif</h3>
        <div className="h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={report.xgTimeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey="minute" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Area type="monotone" dataKey="homeXg" name={homeName} stroke="#10b981" fill="#10b981" fillOpacity={0.18} strokeWidth={2} isAnimationActive={false} />
              <Area type="monotone" dataKey="awayXg" name={awayName} stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.14} strokeWidth={2} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Passing Network (Home) */}
      <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
        <h3 className="text-sm font-semibold">Passing Network ({homeName})</h3>
        <svg viewBox="0 0 100 62" className="w-full rounded-lg bg-[#0f172a] border border-slate-800">
          <rect x="2" y="2" width="96" height="58" fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth="0.4" />
          <line x1="50" y1="2" x2="50" y2="60" stroke="rgba(148,163,184,0.22)" strokeWidth="0.3" />
          {report.passingNetwork
            .filter((e) => e.team === 'home')
            .map((e, i) => {
              const from = report.playerRatings.find((p) => p.playerId === e.fromId);
              const to = report.playerRatings.find((p) => p.playerId === e.toId);
              if (!from || !to) return null;
              return (
                <line
                  key={i}
                  x1={2 + (from.avgX / 100) * 96}
                  y1={2 + (from.avgY / 100) * 58}
                  x2={2 + (to.avgX / 100) * 96}
                  y2={2 + (to.avgY / 100) * 58}
                  stroke="#10b981"
                  strokeOpacity={Math.min(0.85, 0.25 + e.count * 0.08)}
                  strokeWidth={Math.min(2.2, 0.35 + e.count * 0.16)}
                />
              );
            })}
          {report.playerRatings
            .filter((p) => p.team === 'home')
            .map((p) => (
              <g key={p.playerId}>
                <circle
                  cx={2 + (p.avgX / 100) * 96}
                  cy={2 + (p.avgY / 100) * 58}
                  r="2.2"
                  fill="#10b981"
                  stroke="#ffffff"
                  strokeWidth="0.4"
                />
                <text
                  x={2 + (p.avgX / 100) * 96}
                  y={2 + (p.avgY / 100) * 58 - 3}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="2.8"
                >
                  {p.name.split(' ').slice(-1)[0]}
                </text>
              </g>
            ))}
        </svg>
      </div>

      {/* Heatmap (Home) */}
      <div className="p-4 bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
        <h3 className="text-sm font-semibold">Heatmap Aktivitas ({homeName})</h3>
        <svg viewBox="0 0 100 62" className="w-full rounded-lg bg-[#0b1320] border border-slate-800">
          <rect x="2" y="2" width="96" height="58" fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth="0.4" />
          <line x1="50" y1="2" x2="50" y2="60" stroke="rgba(148,163,184,0.2)" strokeWidth="0.3" />
          {report.playerRatings
            .filter((p) => p.team === 'home')
            .flatMap((p) => p.heatPoints)
            .slice(0, 120)
            .map((pt, idx) => (
              <circle
                key={idx}
                cx={2 + (pt.x / 100) * 96}
                cy={2 + (pt.y / 100) * 58}
                r="4.2"
                fill="#f59e0b"
                fillOpacity="0.14"
              />
            ))}
        </svg>
      </div>
    </div>
  );
}
