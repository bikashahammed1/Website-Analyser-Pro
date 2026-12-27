import React from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CategoryScore } from '../engine/types';

function scoreAccent(score: number | null) {
  if (score === null) {
    return {
      text: 'text-slate-400',
      bar: 'bg-slate-600',
      hex: '#64748b',
      ring: 'hover:border-slate-500/40',
    };
  }
  if (score >= 85) {
    return {
      text: 'text-emerald-400',
      bar: 'bg-gradient-to-r from-emerald-500 to-cyan-400',
      hex: '#10b981',
      ring: 'hover:border-emerald-400/40',
    };
  }
  if (score >= 65) {
    return {
      text: 'text-cyan-300',
      bar: 'bg-gradient-to-r from-cyan-500 to-violet-500',
      hex: '#22d3ee',
      ring: 'hover:border-cyan-400/40',
    };
  }
  if (score >= 45) {
    return {
      text: 'text-amber-400',
      bar: 'bg-gradient-to-r from-amber-500 to-orange-400',
      hex: '#f59e0b',
      ring: 'hover:border-amber-400/40',
    };
  }
  return {
    text: 'text-rose-400',
    bar: 'bg-gradient-to-r from-rose-500 to-pink-500',
    hex: '#f43f5e',
    ring: 'hover:border-rose-400/40',
  };
}

export function ScoreCardsGrid({
  scores,
  visibleCards,
  onSelectCategory,
}: {
  scores: Record<CategoryScore['id'], CategoryScore>;
  visibleCards?: Record<CategoryScore['id'], boolean>;
  onSelectCategory?: (id: CategoryScore['id']) => void;
}) {
  const ordered: CategoryScore[] = [
    scores.overall,
    scores.seo,
    scores.performance,
    scores.security,
    scores.mobile,
    scores.technical,
    scores.content,
    scores.health,
  ];
  const visibleOrdered = visibleCards
    ? ordered.filter((c) => visibleCards[c.id] !== false)
    : ordered;

  const chartData = ordered.slice(1).map((c) => ({
    name: c.label.replace(' Friendly', '').replace(' Quality', '').replace(' & SSL', '').replace(' Audit', '').replace('Website ', ''),
    score: c.score ?? 0,
    hasData: c.score !== null,
  }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {visibleOrdered.map((cat) => {
          const accent = scoreAccent(cat.score);
          const isOverall = cat.id === 'overall';
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory?.(cat.id)}
              className={`text-left rounded-xl p-4 glass-panel transition-colors cursor-pointer ${accent.ring} ${
                isOverall ? 'ring-1 ring-cyan-500/25 bg-[#0e1633]/90' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-slate-300 truncate">{cat.label}</span>
                <span className={`font-mono text-2xl font-semibold tabular-nums ${accent.text}`}>
                  {cat.score !== null ? cat.score : '—'}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden mb-3">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${accent.bar}`}
                  style={{ width: `${cat.score ?? 0}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                <span className="text-emerald-400/90">{cat.passed} pass</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400/90">{cat.warnings} warn</span>
                <span aria-hidden="true">·</span>
                <span className="text-rose-400/90">{cat.failed} fail</span>
                {cat.unavailable > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">{cat.unavailable} n/a</span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Category score comparison chart */}
      <div className="rounded-xl p-4 glass-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-slate-100">Category Score Distribution</h3>
          <span className="text-xs text-slate-400">
            Scores exclude unavailable checks (0–100 scale)
          </span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 12, left: -20, bottom: 0 }}>
              <XAxis
                dataKey="name"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(148,163,184,0.18)' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(34,211,238,0.06)' }}
                contentStyle={{
                  backgroundColor: '#0b1124',
                  borderColor: 'rgba(148,163,184,0.22)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#f1f5f9',
                }}
                formatter={(val: unknown, _name: unknown, props: { payload?: { hasData?: boolean } }) =>
                  props.payload?.hasData ? [`${val}/100`, 'Score'] : ['Unavailable', 'Score']
                }
              />
              <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={42}>
                {chartData.map((entry, idx) => (
                  <Cell
                    key={idx}
                    fill={scoreAccent(entry.hasData ? entry.score : null).hex}
                    fillOpacity={0.85}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
