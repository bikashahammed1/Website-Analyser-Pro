import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bot,
  CheckCircle2,
  Download,
  ExternalLink,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { AnalysisReport, ScoredSeoKeyword } from '../engine/types';
import { exportKeywordsCsv } from '../engine/exports';
import { safeHref } from './BrandMark';

function scoreBadgeClass(score: number): string {
  if (score >= 75) return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
  if (score >= 55) return 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30';
  if (score >= 35) return 'text-amber-300 bg-amber-500/15 border-amber-500/30';
  return 'text-rose-300 bg-rose-500/15 border-rose-500/30';
}

function barColorClass(score: number): string {
  if (score >= 75) return 'bg-emerald-400';
  if (score >= 55) return 'bg-cyan-400';
  if (score >= 35) return 'bg-amber-400';
  return 'bg-rose-400';
}

function typeLabel(t: ScoredSeoKeyword['type']): string {
  if (t === 'primary') return 'Primary';
  if (t === 'secondary') return 'Target';
  if (t === 'auto-3gram') return '3-word';
  if (t === 'auto-2gram') return '2-word';
  return '1-word';
}

export function KeywordsAiSearchSection({ report }: { report: AnalysisReport }) {
  const ki = report.keywordIntelligence;
  const [subTab, setSubTab] = useState<'all' | 'google' | 'ai'>('all');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'manual' | 'strong-google' | 'strong-ai' | 'risk'>('all');
  const [sortBy, setSortBy] = useState<'combined' | 'google' | 'ai' | 'occurrences' | 'density'>('combined');
  const [selectedKw, setSelectedKw] = useState<ScoredSeoKeyword | null>(null);

  const filteredKeywords = useMemo(() => {
    if (!ki) return [];
    const q = search.trim().toLowerCase();
    const list = ki.keywords.filter((k) => {
      if (q && !k.keyword.toLowerCase().includes(q) && !k.intentHint.toLowerCase().includes(q)) return false;
      if (filter === 'manual') return k.type === 'primary' || k.type === 'secondary';
      if (filter === 'strong-google') return k.googleScore >= 75;
      if (filter === 'strong-ai') return k.aiScore >= 75;
      if (filter === 'risk') return k.densityPercent > 3.5;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'google') return b.googleScore - a.googleScore;
      if (sortBy === 'ai') return b.aiScore - a.aiScore;
      if (sortBy === 'occurrences') return b.occurrences - a.occurrences;
      if (sortBy === 'density') return b.densityPercent - a.densityPercent;
      return (b.googleScore + b.aiScore) - (a.googleScore + a.aiScore);
    });
  }, [ki, search, filter, sortBy]);

  if (!ki) {
    return (
      <div className="rounded-xl p-6 glass-panel text-xs text-slate-400">
        Re-run analysis for {report.domain} to compute Google SEO and AI Search (GEO/AEO) keyword scores.
      </div>
    );
  }

  const chartData = ki.keywords.slice(0, 8).map((k) => ({
    name: k.keyword.length > 16 ? `${k.keyword.slice(0, 15)}…` : k.keyword,
    GoogleSEO: k.googleScore,
    AISearch: k.aiScore,
  }));

  return (
    <div className="space-y-5">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="rounded-xl p-4 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-cyan-400" />
            <span>Google SEO Score</span>
          </div>
          <div className="font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {ki.overallGoogleKeywordScore}<span className="text-xs text-slate-500 font-normal">/100</span>
          </div>
          <div className="text-[11px] text-slate-500">Top keywords avg</div>
        </div>
        <div className="rounded-xl p-4 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span>AI Search Score</span>
          </div>
          <div className="font-mono text-2xl font-bold text-violet-300 tabular-nums">
            {ki.overallAiSearchScore}<span className="text-xs text-slate-500 font-normal">/100</span>
          </div>
          <div className="text-[11px] text-slate-500">GEO / AEO readiness</div>
        </div>
        <div className="rounded-xl p-4 glass-panel space-y-1">
          <div className="text-slate-400">Keywords Analyzed</div>
          <div className="font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {ki.totalKeywordsAnalyzed}
          </div>
          <div className="text-[11px] text-slate-500">Auto + target keywords</div>
        </div>
        <div className="rounded-xl p-4 glass-panel space-y-1">
          <div className="text-slate-400">Strong (75+)</div>
          <div className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
            {ki.strongGoogleCount} <span className="text-xs text-slate-500 font-normal">/ {ki.strongAiCount} AI</span>
          </div>
          <div className="text-[11px] text-slate-500">Google / AI Search</div>
        </div>
        <div className="rounded-xl p-4 glass-panel space-y-1">
          <div className="text-slate-400">Stuffing Risk</div>
          <div className={`font-mono text-2xl font-bold tabular-nums ${ki.stuffingRiskCount > 0 ? 'text-amber-300' : 'text-emerald-400'}`}>
            {ki.stuffingRiskCount}
          </div>
          <div className="text-[11px] text-slate-500">&gt;3.5% density</div>
        </div>
      </div>

      {/* Transparency Banner */}
      <div className="rounded-xl p-4 glass-panel border border-cyan-500/20 text-xs space-y-1.5">
        <p className="text-slate-300 leading-relaxed">{ki.methodologyNote}</p>
        <p className="text-amber-300/90 leading-relaxed">{ki.externalDataNote}</p>
      </div>

      {/* Comparison Chart */}
      {chartData.length > 0 && (
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">Top Keywords: Google Search vs AI Search Readiness</h3>
            <div className="flex items-center gap-4 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" /> Google SEO</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-violet-500 inline-block" /> AI Search (GEO/AEO)</span>
            </div>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" tick={{ fill: '#cbd5e1', fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={46} />
                <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="GoogleSEO" name="Google SEO Score" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                <Bar dataKey="AISearch" name="AI Search Score" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/70 border border-slate-800/80">
          {(
            [
              ['all', `All Keywords & Scores (${ki.totalKeywordsAnalyzed})`],
              ['google', 'Top Google Ranking Signals'],
              ['ai', 'AI Search & Crawlers (GEO/AEO)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                subTab === id ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => exportKeywordsCsv(report)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download Keywords CSV
        </button>
      </div>

      {/* Tab 1: Complete Scored Keyword Table */}
      {subTab === 'all' && (
        <div className="space-y-4">
          <div className="rounded-xl glass-panel overflow-hidden">
            <div className="p-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search keyword or intent..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as typeof filter)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
                >
                  <option value="all">All Keywords</option>
                  <option value="manual">Manual Target Only</option>
                  <option value="strong-google">Strong Google (75+)</option>
                  <option value="strong-ai">Strong AI Search (75+)</option>
                  <option value="risk">Stuffing Risk (&gt;3.5%)</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
                >
                  <option value="combined">Sort: Combined Score</option>
                  <option value="google">Sort: Google Score</option>
                  <option value="ai">Sort: AI Search Score</option>
                  <option value="occurrences">Sort: Occurrences</option>
                  <option value="density">Sort: Density %</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="text-left py-2.5 px-4">Keyword / Phrase</th>
                    <th className="text-left py-2.5 px-2">Type</th>
                    <th className="text-left py-2.5 px-3">Google Score</th>
                    <th className="text-left py-2.5 px-3">AI Search Score</th>
                    <th className="text-right py-2.5 px-2">Count</th>
                    <th className="text-right py-2.5 px-2">Density</th>
                    <th className="text-left py-2.5 px-3">Intent</th>
                    <th className="text-center py-2.5 px-2">SERP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 tabular-nums">
                  {filteredKeywords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        No keywords matched this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredKeywords.map((kw) => {
                      const active = selectedKw?.keyword === kw.keyword;
                      return (
                        <tr
                          key={kw.keyword}
                          onClick={() => setSelectedKw(active ? null : kw)}
                          className={`cursor-pointer transition-colors ${active ? 'bg-cyan-500/10' : 'hover:bg-slate-800/35'}`}
                        >
                          <td className="py-2.5 px-4 font-medium text-slate-100">
                            <div>{kw.keyword}</div>
                            <div className="text-[10px] text-slate-500 font-normal mt-0.5 truncate max-w-[260px]">
                              {kw.placements.inTitle && 'Title · '}
                              {kw.placements.inH1 && 'H1 · '}
                              {kw.placements.inUrl && 'URL · '}
                              {kw.placements.inSchema && 'Schema · '}
                              {kw.placements.inQuestionOrAnswer && 'Q&A'}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-[11px] text-slate-400 whitespace-nowrap">
                            {typeLabel(kw.type)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded border font-mono font-semibold text-[11px] ${scoreBadgeClass(kw.googleScore)}`}>
                                {kw.googleScore}
                              </span>
                              <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div className={`h-full ${barColorClass(kw.googleScore)}`} style={{ width: `${kw.googleScore}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded border font-mono font-semibold text-[11px] ${scoreBadgeClass(kw.aiScore)}`}>
                                {kw.aiScore}
                              </span>
                              <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                <div className={`h-full ${barColorClass(kw.aiScore)}`} style={{ width: `${kw.aiScore}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-slate-200">{kw.occurrences}</td>
                          <td className={`py-2.5 px-2 text-right font-mono ${kw.densityPercent > 3.5 ? 'text-amber-300 font-semibold' : 'text-slate-300'}`}>
                            {kw.densityPercent}%
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">{kw.intentHint}</td>
                          <td className="py-2.5 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                            <a
                              href={safeHref(kw.googleSerpUrl) || undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Inspect "${kw.keyword}" on Google Search`}
                              className="inline-flex items-center justify-center p-1.5 rounded-md text-cyan-300 hover:bg-cyan-500/15"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Click-to-inspect Keyword Breakdown Drawer */}
          {selectedKw && (
            <div className="rounded-xl p-5 glass-panel border border-cyan-400/30 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] text-cyan-300 font-medium uppercase tracking-wider">Detailed Keyword Breakdown</div>
                  <h4 className="text-base font-semibold text-slate-100 mt-0.5">{selectedKw.keyword}</h4>
                  <p className="text-xs text-slate-400 mt-1">{selectedKw.strengthNote}</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <div className={`px-3 py-1.5 rounded-lg border font-mono font-semibold ${scoreBadgeClass(selectedKw.googleScore)}`}>
                    Google: {selectedKw.googleScore}/100 ({selectedKw.googleTier})
                  </div>
                  <div className={`px-3 py-1.5 rounded-lg border font-mono font-semibold ${scoreBadgeClass(selectedKw.aiScore)}`}>
                    AI Search: {selectedKw.aiScore}/100 ({selectedKw.aiTier})
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-[11px]">
                {(
                  [
                    ['In Title', selectedKw.placements.inTitle],
                    ['Title Start', selectedKw.placements.inTitleStart],
                    ['In H1', selectedKw.placements.inH1],
                    ['In URL Slug', selectedKw.placements.inUrl],
                    ['Meta Desc', selectedKw.placements.inMetaDesc],
                    ['In H2 / H3', selectedKw.placements.inH2H3],
                    ['First 100 Words', selectedKw.placements.inFirst100],
                    ['Image ALT', selectedKw.placements.inAlt],
                    ['Anchor Text', selectedKw.placements.inAnchor],
                    ['JSON-LD Schema', selectedKw.placements.inSchema],
                    ['Q&A / Direct Ans', selectedKw.placements.inQuestionOrAnswer],
                    ['List / Table', selectedKw.placements.inListOrTable],
                  ] as const
                ).map(([label, ok]) => (
                  <div key={label} className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-1">
                    <span className="text-slate-400 truncate">{label}</span>
                    {ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                  </div>
                ))}
              </div>

              <div className="text-xs text-slate-300 bg-slate-900/60 border border-slate-800 rounded-lg px-3.5 py-2.5">
                <span className="text-cyan-300 font-semibold">Next Best Improvement: </span>
                {selectedKw.improvementTip}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Top Google Ranking Keywords */}
      {subTab === 'google' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ki.topGoogleKeywords.map((kw, idx) => (
            <div key={kw.keyword} className="rounded-xl p-5 glass-panel space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono text-slate-500">#{idx + 1} · {typeLabel(kw.type)} · {kw.intentHint}</div>
                  <h4 className="text-sm font-semibold text-slate-100 mt-0.5">{kw.keyword}</h4>
                </div>
                <span className={`px-2.5 py-1 rounded-lg border font-mono text-xs font-bold ${scoreBadgeClass(kw.googleScore)}`}>
                  {kw.googleScore}/100
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className={`h-full ${barColorClass(kw.googleScore)}`} style={{ width: `${kw.googleScore}%` }} />
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                <span>Count: <strong className="font-mono text-slate-100">{kw.occurrences}</strong></span>
                <span>·</span>
                <span>Density: <strong className="font-mono text-slate-100">{kw.densityPercent}%</strong></span>
                <span>·</span>
                <span>Live Rank: <strong className="text-amber-300">Search Console required</strong></span>
              </div>
              <p className="text-xs text-slate-400">{kw.improvementTip}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: AI Search Readiness & Crawlers */}
      {subTab === 'ai' && (
        <div className="space-y-5">
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Site-Wide AI Search Readiness (GEO / AEO)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                { label: '/llms.txt Discovery File', ok: ki.aiReadinessSignals.llmsTxtFound, detail: 'Guides LLMs to canonical summaries' },
                { label: 'Indexable (No noindex)', ok: ki.aiReadinessSignals.indexable, detail: 'Required for AI search indexing' },
                { label: 'Allows Snippets (No nosnippet)', ok: !ki.aiReadinessSignals.hasNosnippet, detail: 'Allows AI Overview quoting' },
                { label: 'No noai Directive', ok: !ki.aiReadinessSignals.hasNoaiHint, detail: 'Meta robots AI crawl directive' },
                { label: 'FAQ / HowTo Schema', ok: ki.aiReadinessSignals.hasFaqOrHowToSchema, detail: 'Boosts direct Q&A extraction' },
                { label: 'Article / Org / Product Schema', ok: ki.aiReadinessSignals.hasArticleOrOrgSchema, detail: 'Strengthens entity recognition' },
                { label: `Question Headings (${ki.aiReadinessSignals.questionHeadingsCount})`, ok: ki.aiReadinessSignals.hasQuestionHeadings, detail: 'Matches conversational AI queries' },
                { label: 'Structured Lists / Tables', ok: ki.aiReadinessSignals.hasStructuredListsOrTables, detail: 'Easily extracted by LLMs' },
                { label: `Data / Stats Mentions (${ki.aiReadinessSignals.statsAndFactsCount})`, ok: ki.aiReadinessSignals.statsAndFactsCount >= 3, detail: 'Concrete facts improve citations' },
                { label: 'Author / Date Freshness', ok: ki.aiReadinessSignals.authorOrDatePresent, detail: 'Signals trusted & recent info' },
                { label: `Authority Citations (${ki.aiReadinessSignals.outboundAuthorityLinks})`, ok: ki.aiReadinessSignals.outboundAuthorityLinks > 0, detail: '.gov/.edu/.org outbound references' },
              ].map((s) => (
                <div key={s.label} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">{s.label}</span>
                    {s.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <XCircle className="w-4 h-4 text-slate-500 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500">{s.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl glass-panel overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center gap-2">
              <Bot className="w-4 h-4 text-violet-400" />
              <h3 className="text-sm font-semibold text-slate-100">AI Search Crawler Access (Parsed from robots.txt)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="text-left py-2.5 px-4">Crawler User-Agent</th>
                    <th className="text-left py-2.5 px-3">AI Platform</th>
                    <th className="text-left py-2.5 px-3">Status</th>
                    <th className="text-left py-2.5 px-4">robots.txt Rule Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {ki.aiCrawlers.map((c) => (
                    <tr key={c.bot} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-mono text-cyan-300">{c.bot}</td>
                      <td className="py-2.5 px-3 text-slate-200">{c.platform}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={c.status === 'Blocked' ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-medium'}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-400">{c.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
