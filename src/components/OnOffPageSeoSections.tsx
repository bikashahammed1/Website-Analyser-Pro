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
  CheckCircle2,
  ExternalLink,
  Globe,
  Search,
  Shield,
  XCircle,
} from 'lucide-react';
import type { AnalysisReport, AppSettings } from '../engine/types';
import { CopyButton, StatusLabel, safeHref } from './BrandMark';

function BoolBadge({ ok, yesLabel = 'Detected', noLabel = 'Not detected' }: { ok: boolean; yesLabel?: string; noLabel?: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>{yesLabel}</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-slate-500">
      <XCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{noLabel}</span>
    </span>
  );
}

export function OnPageSeoDeepSection({ report }: { report: AnalysisReport }) {
  const { seo, onPage, crawlPages, crawlStats } = report;
  const onPageChecks = report.checks.filter(
    (c) => c.category === 'seo' || c.category === 'technical' || c.category === 'content'
  );
  const [subTab, setSubTab] = useState<'overview' | 'meta' | 'headings' | 'keywords' | 'links' | 'eeat' | 'crawl'>('overview');
  const [serpMode, setSerpMode] = useState<'desktop' | 'mobile'>('desktop');
  const [metaSearch, setMetaSearch] = useState('');
  const [crawlFilter, setCrawlFilter] = useState<'all' | 'issues' | 'failed'>('all');

  const filteredMeta = useMemo(() => {
    const list = onPage?.metaInventory || [];
    const q = metaSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => m.key.toLowerCase().includes(q) || m.value.toLowerCase().includes(q));
  }, [onPage, metaSearch]);

  const filteredPages = crawlPages.filter((p) => {
    if (crawlFilter === 'failed') return p.status >= 400 || p.status === 0;
    if (crawlFilter === 'issues') return p.issues.length > 0;
    return true;
  });

  const headingChartData = onPage
    ? (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const).map((h) => ({
        tag: h.toUpperCase(),
        Count: onPage.headingCounts[h],
      }))
    : [];

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/70 border border-slate-800/80 w-fit">
        {(
          [
            ['overview', 'SERP & Checks'],
            ['meta', `Meta & URL (${onPage?.metaInventory.length ?? 0})`],
            ['headings', 'Headings & Content'],
            ['keywords', 'Keywords & N-Grams'],
            ['links', 'Links & Anchors'],
            ['eeat', 'E-E-A-T & Trust'],
            ['crawl', `Crawl & Robots (${crawlPages.length})`],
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

      {/* 1. Overview & SERP Preview */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* Quick KPI strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Title Length</div>
              <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                {seo.titleLength} chars
              </div>
              <div className="text-[11px] text-slate-500">
                ~{onPage?.serp.titlePxEstimate ?? 0}px {onPage?.serp.titleTruncated ? '(may truncate)' : '(good)'}
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Meta Description</div>
              <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                {seo.metaDescriptionLength} chars
              </div>
              <div className="text-[11px] text-slate-500">
                ~{onPage?.serp.descPxEstimate ?? 0}px {onPage?.serp.descTruncated ? '(may truncate)' : '(good)'}
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Indexability</div>
              <div className={`text-base font-semibold ${seo.indexable ? 'text-emerald-400' : 'text-rose-400'}`}>
                {seo.indexable ? 'Indexable' : 'Blocked'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Canonical: {onPage?.urlAudit.canonicalStatus || (seo.canonical ? 'set' : 'missing')}
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">E-E-A-T Trust Signals</div>
              <div className="font-mono text-base font-semibold text-cyan-300 tabular-nums">
                {onPage ? `${onPage.eeat.scoreSignalsPresent}/${onPage.eeat.scoreSignalsTotal}` : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {seo.wordCount} words · {onPage?.contentDepth.readingTimeMinutes ?? 1} min read
              </div>
            </div>
          </div>

          {/* Live Google SERP & Social Card Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">Google SERP Preview</h3>
                <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSerpMode('desktop')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${serpMode === 'desktop' ? 'bg-slate-800 text-cyan-200' : 'text-slate-400'}`}
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setSerpMode('mobile')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${serpMode === 'mobile' ? 'bg-slate-800 text-cyan-200' : 'text-slate-400'}`}
                  >
                    Mobile
                  </button>
                </div>
              </div>
              <div
                className={`rounded-xl bg-white text-slate-900 p-4 space-y-1.5 border border-slate-200 ${
                  serpMode === 'mobile' ? 'max-w-[360px]' : ''
                }`}
              >
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <div className="w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                    {seo.favicon ? (
                      <img src={seo.favicon} alt="" className="w-4 h-4 object-contain" />
                    ) : (
                      <Globe className="w-3 h-3 text-slate-500" />
                    )}
                  </div>
                  <span className="truncate font-medium text-slate-700">{onPage?.serp.breadcrumbPath || report.domain}</span>
                </div>
                <div className="text-base font-medium text-[#1a0dab] leading-snug line-clamp-2">
                  {seo.title || '(Missing title tag)'}
                </div>
                <p className="text-xs text-[#4d5156] leading-relaxed line-clamp-3">
                  {seo.metaDescription || 'No meta description detected. Search engines may auto-generate a snippet from page text.'}
                </p>
              </div>
              <div className="text-[11px] text-slate-400">
                Estimated title width: <span className="font-mono text-slate-200">{onPage?.serp.titlePxEstimate ?? 0}px / 600px</span> · Description: <span className="font-mono text-slate-200">{onPage?.serp.descPxEstimate ?? 0}px / 920px</span>
              </div>
            </div>

            {/* Social Open Graph Preview */}
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Social Share Preview (Open Graph)</h3>
              <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-900/80">
                {seo.openGraph['og:image'] ? (
                  <img
                    src={seo.openGraph['og:image']}
                    alt={seo.openGraph['og:title'] || report.domain}
                    className="w-full h-36 object-cover bg-slate-950"
                  />
                ) : (
                  <div className="w-full h-24 bg-slate-950 flex items-center justify-center text-xs text-slate-500">
                    No og:image detected
                  </div>
                )}
                <div className="p-3 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {seo.openGraph['og:site_name'] || report.domain}
                  </div>
                  <div className="text-xs font-semibold text-slate-100 line-clamp-1">
                    {seo.openGraph['og:title'] || seo.title || 'Missing og:title'}
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">
                    {seo.openGraph['og:description'] || seo.metaDescription || 'Missing og:description'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span>OG Tags: <span className="font-mono text-cyan-300">{Object.keys(seo.openGraph).length}</span></span>
                <span>Twitter Tags: <span className="font-mono text-cyan-300">{Object.keys(seo.twitterCard).length}</span></span>
              </div>
            </div>
          </div>

          {/* Detailed On-Page Checks Table */}
          <div className="rounded-xl glass-panel overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="text-left py-2.5 px-4">On-Page / Technical Check</th>
                  <th className="text-left py-2.5 px-3">Status</th>
                  <th className="text-left py-2.5 px-3">Detected Value</th>
                  <th className="text-left py-2.5 px-3">Recommended</th>
                  <th className="text-left py-2.5 px-4">Fix</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {onPageChecks.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-medium text-slate-200 whitespace-nowrap">{c.label}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusLabel status={c.status} />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300 max-w-[260px] break-words">
                      {c.value}
                      {c.charCount !== undefined && <span className="text-slate-500 ml-1">({c.charCount}ch)</span>}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{c.recommended}</td>
                    <td className="py-2.5 px-4 text-slate-400 max-w-[260px]">{c.status === 'pass' ? '—' : c.solution || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Meta Inventory & URL Audit */}
      {subTab === 'meta' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">URL Structure Audit</h3>
              <dl className="divide-y divide-slate-800/70 text-xs">
                {[
                  ['Final URL', report.finalUrl],
                  ['URL Length', `${onPage?.urlAudit.length ?? report.finalUrl.length} characters`],
                  ['Path Depth', `${onPage?.urlAudit.pathDepth ?? 0} level(s)`],
                  ['Current Slug', onPage?.urlAudit.slug || '/'],
                  ['Canonical Status', onPage?.urlAudit.canonicalStatus || 'unavailable'],
                  ['Canonical URL', seo.canonical || 'Missing'],
                  ['Trailing Slash Consistency', seo.trailingSlashConsistent ? 'Consistent' : 'Mixed slashes detected'],
                  ['URL Parameters', seo.hasUrlParams ? 'Yes (query string present)' : 'No'],
                ].map(([k, v]) => (
                  <div key={k} className="py-2 flex items-start justify-between gap-4">
                    <dt className="text-slate-400 shrink-0">{k}</dt>
                    <dd className="text-slate-200 font-mono text-right break-all">{v}</dd>
                  </div>
                ))}
              </dl>
              {onPage && onPage.urlAudit.issues.length > 0 && (
                <div className="pt-2 space-y-1 text-xs text-amber-300">
                  {onPage.urlAudit.issues.map((iss, i) => (
                    <p key={i}>• {iss}</p>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Parsed Robots &amp; Indexing Directives</h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex justify-between">
                  <span className="text-slate-400">noindex</span>
                  <span className={onPage?.robotsDirectives.noindex ? 'text-rose-400 font-semibold' : 'text-emerald-400'}>
                    {onPage?.robotsDirectives.noindex ? 'YES' : 'No'}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex justify-between">
                  <span className="text-slate-400">nofollow</span>
                  <span className={onPage?.robotsDirectives.nofollow ? 'text-amber-300 font-semibold' : 'text-emerald-400'}>
                    {onPage?.robotsDirectives.nofollow ? 'YES' : 'No'}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex justify-between">
                  <span className="text-slate-400">noarchive</span>
                  <span className="font-mono text-slate-200">{onPage?.robotsDirectives.noarchive ? 'Yes' : 'No'}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex justify-between">
                  <span className="text-slate-400">nosnippet</span>
                  <span className="font-mono text-slate-200">{onPage?.robotsDirectives.nosnippet ? 'Yes' : 'No'}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex justify-between">
                  <span className="text-slate-400">noimageindex</span>
                  <span className="font-mono text-slate-200">{onPage?.robotsDirectives.noimageindex ? 'Yes' : 'No'}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex justify-between">
                  <span className="text-slate-400">max-image-preview</span>
                  <span className="font-mono text-slate-200">{onPage?.robotsDirectives.maxImagePreview || 'default'}</span>
                </div>
              </div>
              <div className="text-xs text-slate-400 pt-1 space-y-1">
                <div>Meta Robots: <span className="font-mono text-slate-200">{seo.metaRobots || 'Not set'}</span></div>
                <div>X-Robots-Tag: <span className="font-mono text-slate-200">{seo.xRobotsTag || 'Not set'}</span></div>
                <div>Hreflang Tags: <span className="font-mono text-slate-200">{seo.hreflang.length > 0 ? seo.hreflang.map((h) => h.lang).join(', ') : 'None'}</span></div>
              </div>
            </div>
          </div>

          {/* Complete Meta Tag Inventory */}
          <div className="rounded-xl glass-panel overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Complete &lt;meta&gt; Tag Inventory</h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={metaSearch}
                  onChange={(e) => setMetaSearch(e.target.value)}
                  placeholder="Filter meta tags..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
                />
              </div>
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 sticky top-0 bg-slate-950/95">
                    <th className="text-left py-2.5 px-4">Attribute</th>
                    <th className="text-left py-2.5 px-3">Name / Property</th>
                    <th className="text-left py-2.5 px-4">Content</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredMeta.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-500">No meta tags matched.</td>
                    </tr>
                  ) : (
                    filteredMeta.map((m, i) => (
                      <tr key={i} className="hover:bg-slate-800/30">
                        <td className="py-2 px-4 font-mono text-[11px] text-slate-400">{m.attr}</td>
                        <td className="py-2 px-3 font-mono text-cyan-300 whitespace-nowrap">{m.key}</td>
                        <td className="py-2 px-4 font-mono text-[11px] text-slate-300 break-all">{m.value || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Headings & Content Structure */}
      {subTab === 'headings' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {[
              ['Words', seo.wordCount],
              ['Unique Words', onPage?.contentDepth.uniqueWords ?? '—'],
              ['Sentences', onPage?.contentDepth.sentenceCount ?? '—'],
              ['Avg Words/Sent', onPage?.contentDepth.avgWordsPerSentence ?? '—'],
              ['Reading Time', `${onPage?.contentDepth.readingTimeMinutes ?? 1} min`],
              ['Text/HTML Ratio', `${seo.textToHtmlRatio}%`],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl p-3.5 glass-panel">
                <div className="text-slate-400">{k}</div>
                <div className="font-mono text-base font-semibold text-slate-100 mt-1 tabular-nums">{v}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Heading Distribution (H1–H6)</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={headingChartData}>
                    <XAxis dataKey="tag" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                    <Bar dataKey="Count" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400 pt-1">
                <span>Lists (ul/ol): <span className="font-mono text-slate-200">{onPage?.contentDepth.listCount ?? 0}</span></span>
                <span>Tables: <span className="font-mono text-slate-200">{onPage?.contentDepth.tableCount ?? 0}</span></span>
                <span>Blockquotes: <span className="font-mono text-slate-200">{onPage?.contentDepth.blockquoteCount ?? 0}</span></span>
                <span>Bold/Em: <span className="font-mono text-slate-200">{onPage?.contentDepth.emphasisCount ?? 0}</span></span>
                <span>Iframes: <span className="font-mono text-slate-200">{onPage?.contentDepth.iframeCount ?? 0}</span></span>
                <span>Videos: <span className="font-mono text-slate-200">{onPage?.contentDepth.videoCount ?? 0}</span></span>
              </div>
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Complete Heading Outline</h3>
                <span className="text-xs text-slate-400">{seo.headings.length} heading(s)</span>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1 text-xs">
                {seo.headings.length === 0 ? (
                  <p className="text-slate-500">No headings detected on this page.</p>
                ) : (
                  seo.headings.map((h, i) => (
                    <div
                      key={i}
                      style={{ paddingLeft: `${(h.level - 1) * 14}px` }}
                      className="flex items-start gap-2 py-1 border-b border-slate-800/40"
                    >
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 shrink-0">
                        H{h.level}
                      </span>
                      <span className="text-slate-200">{h.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Keywords & N-Grams */}
      {subTab === 'keywords' && (
        <div className="space-y-5">
          <div className="rounded-xl p-5 glass-panel space-y-3 overflow-x-auto">
            <h3 className="text-sm font-semibold text-slate-100">Target Keyword Placement Matrix</h3>
            {seo.keywords.length === 0 ? (
              <p className="text-xs text-slate-400">
                Add a Primary Keyword or Secondary Keywords inside Advanced Options (URL bar) and re-run to inspect placement across Title, URL, Meta Description, H1, H2, First 100 words, Image ALT, and Anchor Text.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="text-left py-2 pr-3">Keyword</th>
                    <th className="text-center py-2 px-1.5">Title</th>
                    <th className="text-center py-2 px-1.5">URL</th>
                    <th className="text-center py-2 px-1.5">Meta</th>
                    <th className="text-center py-2 px-1.5">H1</th>
                    <th className="text-center py-2 px-1.5">H2</th>
                    <th className="text-center py-2 px-1.5">100w</th>
                    <th className="text-center py-2 px-1.5">ALT</th>
                    <th className="text-center py-2 px-1.5">Anchor</th>
                    <th className="text-right py-2 px-2">Count</th>
                    <th className="text-right py-2 px-2">Density</th>
                    <th className="text-left py-2 pl-2">Intent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 tabular-nums">
                  {seo.keywords.map((kw, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-3 font-medium text-slate-100 whitespace-nowrap">
                        {kw.keyword}
                        {kw.isPrimary && <span className="ml-1.5 text-[10px] text-cyan-300">(Primary)</span>}
                      </td>
                      {[kw.inTitle, kw.inUrl, kw.inMetaDesc, kw.inH1, kw.inH2, kw.inFirst100, kw.inAlt, kw.inAnchor].map((flag, idx) => (
                        <td key={idx} className="py-2 px-1.5 text-center font-mono">
                          {flag ? <span className="text-emerald-400">✓</span> : <span className="text-slate-600">—</span>}
                        </td>
                      ))}
                      <td className="py-2 px-2 text-right font-mono text-slate-200">{kw.occurrences}</td>
                      <td className={`py-2 px-2 text-right font-mono ${kw.densityPercent > 3 ? 'text-amber-300' : 'text-slate-200'}`}>
                        {kw.densityPercent}%
                      </td>
                      <td className="py-2 pl-2 text-slate-400 whitespace-nowrap">{kw.intentHint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Top Single Terms (1-gram)</h3>
              <div className="space-y-1.5 text-xs">
                {seo.topTerms.length === 0 ? (
                  <p className="text-slate-500">Not enough visible text.</p>
                ) : (
                  seo.topTerms.map((t) => (
                    <div key={t.term} className="flex justify-between py-1 border-b border-slate-800/50">
                      <span className="text-slate-200 font-mono">{t.term}</span>
                      <span className="text-cyan-300 font-mono tabular-nums">{t.count}×</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Top 2-Word Phrases (Bigram)</h3>
              <div className="space-y-1.5 text-xs">
                {!onPage?.ngrams.bigrams.length ? (
                  <p className="text-slate-500">No repeated 2-word phrases found.</p>
                ) : (
                  onPage.ngrams.bigrams.map((g) => (
                    <div key={g.phrase} className="flex justify-between py-1 border-b border-slate-800/50">
                      <span className="text-slate-200 font-mono truncate pr-2">{g.phrase}</span>
                      <span className="text-violet-300 font-mono tabular-nums shrink-0">{g.count}× ({g.densityPercent}%)</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Top 3-Word Phrases (Trigram)</h3>
              <div className="space-y-1.5 text-xs">
                {!onPage?.ngrams.trigrams.length ? (
                  <p className="text-slate-500">No repeated 3-word phrases found.</p>
                ) : (
                  onPage.ngrams.trigrams.map((g) => (
                    <div key={g.phrase} className="flex justify-between py-1 border-b border-slate-800/50">
                      <span className="text-slate-200 font-mono truncate pr-2">{g.phrase}</span>
                      <span className="text-emerald-300 font-mono tabular-nums shrink-0">{g.count}× ({g.densityPercent}%)</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. On-Page Link Architecture & Anchors */}
      {subTab === 'links' && onPage && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
            {[
              ['Total Anchors', onPage.linkArchitecture.total],
              ['Internal Links', onPage.linkArchitecture.internal],
              ['External Links', onPage.linkArchitecture.external],
              ['Dofollow', onPage.linkArchitecture.dofollow],
              ['Nofollow', onPage.linkArchitecture.nofollow],
              ['Sponsored / UGC', `${onPage.linkArchitecture.sponsored} / ${onPage.linkArchitecture.ugc}`],
              ['Empty Anchors', onPage.linkArchitecture.emptyAnchors],
              ['Image Anchors', onPage.linkArchitecture.imageAnchors],
              ['Generic Anchors', onPage.linkArchitecture.genericAnchors],
              ['Duplicate URLs', onPage.linkArchitecture.duplicateLinks],
              ['Unsafe _blank', onPage.linkArchitecture.targetBlankUnsafe],
              ['Breadcrumbs', seo.breadcrumbsDetected ? 'Yes' : 'No'],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl p-3.5 glass-panel">
                <div className="text-slate-400">{k}</div>
                <div className="font-mono text-base font-semibold text-slate-100 mt-1 tabular-nums">{v}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Top Anchor Texts</h3>
              <div className="divide-y divide-slate-800/60 text-xs max-h-72 overflow-y-auto">
                {onPage.linkArchitecture.topAnchors.length === 0 ? (
                  <p className="text-slate-500">No anchor texts extracted.</p>
                ) : (
                  onPage.linkArchitecture.topAnchors.map((a, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-3">
                      <span className="text-slate-200 truncate">{a.text}</span>
                      <span className="font-mono text-[11px] shrink-0 text-slate-400">
                        {a.isInternal ? 'Internal' : 'External'} · <span className="text-cyan-300">{a.count}×</span>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Most Linked Internal Paths</h3>
              <div className="divide-y divide-slate-800/60 text-xs max-h-72 overflow-y-auto">
                {onPage.linkArchitecture.topInternalPaths.length === 0 ? (
                  <p className="text-slate-500">No internal paths found.</p>
                ) : (
                  onPage.linkArchitecture.topInternalPaths.map((p, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-3">
                      <span className="font-mono text-cyan-300 truncate">{p.path}</span>
                      <span className="font-mono text-slate-300 tabular-nums shrink-0">{p.count} link(s)</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. E-E-A-T & On-Page Trust */}
      {subTab === 'eeat' && onPage && (
        <div className="rounded-xl p-5 glass-panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">On-Page E-E-A-T &amp; Credibility Signals</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Observable experience, expertise, authoritativeness, and trust markers found directly on this page.
              </p>
            </div>
            <div className="font-mono text-sm font-semibold text-cyan-300">
              {onPage.eeat.scoreSignalsPresent}/{onPage.eeat.scoreSignalsTotal} signals
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              { label: 'Author Byline / Meta', ok: Boolean(onPage.eeat.authorDetected), detail: onPage.eeat.authorDetected || 'Not detected' },
              { label: 'Published Date', ok: Boolean(onPage.eeat.publishedDate), detail: onPage.eeat.publishedDate || 'Not detected' },
              { label: 'Last Modified Date', ok: Boolean(onPage.eeat.modifiedDate), detail: onPage.eeat.modifiedDate || 'Not detected' },
              { label: 'Contact Page Link', ok: onPage.eeat.hasContactLink, detail: 'Looked for contact/support links' },
              { label: 'About / Team Page Link', ok: onPage.eeat.hasAboutLink, detail: 'Looked for about/story/team links' },
              { label: 'Privacy Policy Link', ok: onPage.eeat.hasPrivacyLink, detail: 'Essential trust & legal page' },
              { label: 'Terms of Service Link', ok: onPage.eeat.hasTermsLink, detail: 'Legal clarity for visitors' },
              { label: 'Editorial / Disclaimer Link', ok: onPage.eeat.hasEditorialOrDisclaimer, detail: 'Helpful for YMYL/content sites' },
              { label: 'Cookie Policy Link', ok: onPage.eeat.hasCookiePolicyLink, detail: 'Privacy compliance hint' },
              { label: 'Email or Phone (mailto:/tel:)', ok: onPage.eeat.hasEmailOrPhone, detail: 'Direct reachable contact' },
              { label: 'Address / PostalAddress Markup', ok: onPage.eeat.hasAddressMarkup, detail: '<address> or schema markup' },
              { label: 'Copyright Notice', ok: onPage.eeat.hasCopyrightNotice, detail: 'Footer / body © notice' },
            ].map((item) => (
              <div key={item.label} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200">{item.label}</span>
                  <BoolBadge ok={item.ok} yesLabel="Yes" noLabel="No" />
                </div>
                <p className="text-[11px] text-slate-400 truncate">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Crawled Pages & Robots/Sitemap */}
      {subTab === 'crawl' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Pages Analyzed</div>
              <div className="font-mono text-lg font-semibold text-slate-100 mt-1 tabular-nums">{crawlStats.pagesAnalyzed}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Failed Pages</div>
              <div className="font-mono text-lg font-semibold text-rose-400 mt-1 tabular-nums">{crawlStats.pagesFailed}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Duplicate Titles</div>
              <div className="font-mono text-lg font-semibold text-amber-300 mt-1 tabular-nums">{crawlStats.duplicateTitles.length}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Canonical Conflicts</div>
              <div className="font-mono text-lg font-semibold text-amber-300 mt-1 tabular-nums">{crawlStats.canonicalConflicts.length}</div>
            </div>
          </div>

          <div className="rounded-xl glass-panel overflow-hidden">
            <div className="p-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">Crawled Pages ({filteredPages.length})</span>
              <div className="flex gap-1.5 text-xs">
                {(['all', 'issues', 'failed'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCrawlFilter(f)}
                    className={`px-2.5 py-1 rounded-md capitalize cursor-pointer ${
                      crawlFilter === f ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="text-left py-2 px-4">URL</th>
                    <th className="text-right py-2 px-2">Depth</th>
                    <th className="text-right py-2 px-2">HTTP</th>
                    <th className="text-right py-2 px-2">Words</th>
                    <th className="text-right py-2 px-2">Missing ALT</th>
                    <th className="text-left py-2 px-4">Issues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredPages.map((p) => (
                    <tr key={p.url} className="hover:bg-slate-800/30">
                      <td className="py-2 px-4 font-mono text-[11px] text-cyan-300 max-w-[280px] truncate">{p.url}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-400">{p.depth}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{p.status || 'ERR'}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{p.wordCount}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{p.imagesMissingAlt}</td>
                      <td className="py-2 px-4 text-slate-300">{p.issues.length ? p.issues.join(' · ') : 'None'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">robots.txt</h3>
                <span className="text-xs text-slate-400">
                  {seo.robotsTxt.found ? `HTTP ${seo.robotsTxt.status} · ${seo.robotsTxt.disallowPaths?.length ?? 0} disallow` : 'Not detected'}
                </span>
              </div>
              {seo.robotsTxt.contentPreview ? (
                <pre className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-300 max-h-52 overflow-auto whitespace-pre-wrap">
                  {seo.robotsTxt.contentPreview}
                </pre>
              ) : (
                <p className="text-xs text-slate-500">No accessible robots.txt content.</p>
              )}
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">sitemap.xml</h3>
                <span className="text-xs text-slate-400">
                  {seo.sitemapXml.found ? `${seo.sitemapXml.urlCount} URL(s)` : 'Not detected'}
                </span>
              </div>
              {seo.sitemapXml.sampleUrls.length > 0 ? (
                <div className="max-h-52 overflow-y-auto space-y-1 text-[11px] font-mono text-cyan-300">
                  {seo.sitemapXml.sampleUrls.map((u) => (
                    <div key={u} className="truncate">{u}</div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No XML sitemap URLs discovered.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function OffPageSeoDeepSection({
  report,
  settings,
}: {
  report: AnalysisReport;
  settings: AppSettings;
}) {
  const offPage = report.offPage;
  const offPageChecks = report.checks.filter((c) => c.category === 'offpage');
  const [subTab, setSubTab] = useState<'overview' | 'outbound' | 'social' | 'trust' | 'research'>('overview');
  const [domainSearch, setDomainSearch] = useState('');

  // Optional Google PageSpeed / CrUX field check
  const [psiData, setPsiData] = useState<{
    performanceScore: number | null;
    seoScore: number | null;
    lcp: string;
    cls: string;
    inp: string;
  } | null>(null);
  const [psiLoading, setPsiLoading] = useState(false);
  const [psiError, setPsiError] = useState('');

  // Optional OpenPageRank check
  const [oprData, setOprData] = useState<{
    pageRankInteger: number | null;
    pageRankDecimal: number | null;
    rank: string | null;
  } | null>(null);
  const [oprLoading, setOprLoading] = useState(false);
  const [oprError, setOprError] = useState('');

  const filteredDomains = useMemo(() => {
    const list = offPage?.outboundProfile.topExternalDomains || [];
    const q = domainSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((d) => d.domain.includes(q) || d.sampleAnchor.toLowerCase().includes(q));
  }, [offPage, domainSearch]);

  const runPageSpeedCheck = async () => {
    const key = settings.trafficApis.pageSpeedApiKey.trim();
    if (!key) {
      setPsiError('Add your optional Google PageSpeed Insights API key in Settings first.');
      return;
    }
    setPsiError('');
    setPsiLoading(true);
    try {
      const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(report.finalUrl)}&strategy=mobile&category=PERFORMANCE&category=SEO&key=${encodeURIComponent(key)}`;
      const res = await fetch(apiUrl);
      const data = (await res.json()) as {
        lighthouseResult?: { categories?: { performance?: { score?: number }; seo?: { score?: number } } };
        loadingExperience?: {
          metrics?: {
            LARGEST_CONTENTFUL_PAINT_MS?: { percentile?: number };
            CUMULATIVE_LAYOUT_SHIFT_SCORE?: { percentile?: number };
            INTERACTION_TO_NEXT_PAINT?: { percentile?: number };
          };
        };
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message || `PageSpeed API HTTP ${res.status}`);
      const m = data.loadingExperience?.metrics;
      setPsiData({
        performanceScore: data.lighthouseResult?.categories?.performance?.score != null ? Math.round(data.lighthouseResult.categories.performance.score * 100) : null,
        seoScore: data.lighthouseResult?.categories?.seo?.score != null ? Math.round(data.lighthouseResult.categories.seo.score * 100) : null,
        lcp: m?.LARGEST_CONTENTFUL_PAINT_MS?.percentile != null ? `${m.LARGEST_CONTENTFUL_PAINT_MS.percentile} ms` : 'Unavailable',
        cls: m?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile != null ? String(m.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100) : 'Unavailable',
        inp: m?.INTERACTION_TO_NEXT_PAINT?.percentile != null ? `${m.INTERACTION_TO_NEXT_PAINT.percentile} ms` : 'Unavailable',
      });
    } catch (err) {
      setPsiError(err instanceof Error ? err.message : 'PageSpeed check failed.');
    } finally {
      setPsiLoading(false);
    }
  };

  const runOpenPageRankCheck = async () => {
    const key = (settings.trafficApis.openPageRankApiKey || '').trim();
    if (!key) {
      setOprError('Add your optional OpenPageRank API key in Settings first.');
      return;
    }
    setOprError('');
    setOprLoading(true);
    try {
      const res = await fetch(
        `https://openpagerank.com/api/v1.0/getPageRank?domains%5B0%5D=${encodeURIComponent(report.domain)}`,
        { headers: { 'API-OPR': key } }
      );
      const data = (await res.json()) as {
        response?: Array<{ page_rank_integer?: number; page_rank_decimal?: number; rank?: string | null; error?: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `OpenPageRank HTTP ${res.status}`);
      const row = data.response?.[0];
      if (!row || row.error) throw new Error(row?.error || 'No OpenPageRank data returned.');
      setOprData({
        pageRankInteger: row.page_rank_integer ?? null,
        pageRankDecimal: row.page_rank_decimal ?? null,
        rank: row.rank ?? null,
      });
    } catch (err) {
      setOprError(err instanceof Error ? err.message : 'OpenPageRank request failed (browser CORS may apply in demo mode).');
    } finally {
      setOprLoading(false);
    }
  };

  if (!offPage) {
    return (
      <div className="rounded-xl p-6 glass-panel text-xs text-slate-400">
        Re-run analysis for {report.domain} to generate complete Off-Page SEO signals.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/70 border border-slate-800/80 w-fit">
        {(
          [
            ['overview', 'Observable Signals'],
            ['outbound', `Outbound Domains (${offPage.outboundProfile.uniqueExternalDomains})`],
            ['social', `Social & Brand (${offPage.socialProfiles.length})`],
            ['trust', 'Trust Files & DNS'],
            ['research', 'Backlinks & Research Hub'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              subTab === id ? 'bg-violet-500/20 text-violet-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. Overview & Observable Signals */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Domain Age (RDAP)</div>
              <div className="font-mono text-base font-semibold text-cyan-300">
                {offPage.domainAuthoritySignals.domainAgeLabel}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {offPage.domainAuthoritySignals.registrar || 'Registrar unavailable'}
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">External Domains Linked</div>
              <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                {offPage.outboundProfile.uniqueExternalDomains}
              </div>
              <div className="text-[11px] text-slate-500">
                {offPage.outboundProfile.totalExternalLinks} outbound link(s)
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Social / Entity Profiles</div>
              <div className="font-mono text-base font-semibold text-emerald-300 tabular-nums">
                {offPage.socialProfiles.length}
              </div>
              <div className="text-[11px] text-slate-500">
                {offPage.sameAsUrls.length} schema sameAs URL(s)
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Email DNS Trust</div>
              <div className="font-mono text-base font-semibold text-slate-100">
                SPF: {offPage.emailTrust.hasSpf ? '✓' : '—'} · DMARC: {offPage.emailTrust.hasDmarc ? '✓' : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {offPage.emailTrust.mxCount} MX record(s)
              </div>
            </div>
          </div>

          <div className="rounded-xl glass-panel overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="text-left py-2.5 px-4">Off-Page Signal Check</th>
                  <th className="text-left py-2.5 px-3">Status</th>
                  <th className="text-left py-2.5 px-3">Detected Value</th>
                  <th className="text-left py-2.5 px-4">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {offPageChecks.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-medium text-slate-200 whitespace-nowrap">{c.label}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><StatusLabel status={c.status} /></td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">{c.value}</td>
                    <td className="py-2.5 px-4 text-slate-400">{c.solution || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl p-5 glass-panel space-y-2">
              <h3 className="text-sm font-semibold text-slate-100">Authority &amp; Entity Markup Hints</h3>
              <dl className="divide-y divide-slate-800/60">
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-400">Organization / Person Schema</dt>
                  <dd><BoolBadge ok={offPage.domainAuthoritySignals.hasOrganizationSchema} /></dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-400">Review / Rating Schema</dt>
                  <dd><BoolBadge ok={offPage.domainAuthoritySignals.hasReviewOrRatingSchema} /></dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-400">Cross-Domain Canonical</dt>
                  <dd className="font-mono text-slate-300 truncate max-w-[220px]">
                    {offPage.crossDomainCanonical || 'None (same domain)'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-400">RDAP Protection Status</dt>
                  <dd className="font-mono text-slate-300 text-right">
                    {offPage.domainAuthoritySignals.registrationStatuses.length > 0
                      ? offPage.domainAuthoritySignals.registrationStatuses.slice(0, 2).join(', ')
                      : 'Unavailable'}
                  </dd>
                </div>
              </dl>
            </div>
            <div className="rounded-xl p-5 glass-panel space-y-2">
              <h3 className="text-sm font-semibold text-slate-100">Honesty Boundary (Off-Page SEO)</h3>
              <p className="text-slate-400 leading-relaxed">
                This tab strictly separates <span className="text-cyan-300 font-medium">real observable off-page signals</span> (outbound links, rel attributes, social/sameAs entity footprint, DNS SPF/DMARC, RDAP domain age, and public trust files) from <span className="text-amber-300 font-medium">web-wide index metrics</span> like inbound backlinks, referring domains, and DA/DR — which are never fabricated. Open the <strong>Backlinks &amp; Research Hub</strong> tab for direct lookups.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2. Outbound Domains */}
      {subTab === 'outbound' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              ['Dofollow Outbound', offPage.outboundProfile.dofollowExternal],
              ['Nofollow Outbound', offPage.outboundProfile.nofollowExternal],
              ['Sponsored / UGC', `${offPage.outboundProfile.sponsoredExternal} / ${offPage.outboundProfile.ugcExternal}`],
              ['.gov/.edu/.org Links', offPage.outboundProfile.highTrustTldLinks],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl p-4 glass-panel">
                <div className="text-slate-400">{k}</div>
                <div className="font-mono text-lg font-semibold text-slate-100 mt-1 tabular-nums">{v}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl glass-panel overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Top Linked External Domains</h3>
              <input
                type="text"
                value={domainSearch}
                onChange={(e) => setDomainSearch(e.target.value)}
                placeholder="Search domain or anchor..."
                className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="text-left py-2.5 px-4">External Domain</th>
                    <th className="text-right py-2.5 px-2">Links</th>
                    <th className="text-right py-2.5 px-2">Dofollow</th>
                    <th className="text-right py-2.5 px-2">Nofollow</th>
                    <th className="text-left py-2.5 px-3">Flags</th>
                    <th className="text-left py-2.5 px-4">Sample Anchor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredDomains.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">No external domains found.</td>
                    </tr>
                  ) : (
                    filteredDomains.map((d) => (
                      <tr key={d.domain} className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-mono text-cyan-300">{d.domain}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-200">{d.count}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-400">{d.dofollowCount}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">{d.nofollowCount}</td>
                        <td className="py-2.5 px-3 space-x-1.5 whitespace-nowrap">
                          {d.isHighTrustTld && <span className="text-[11px] text-emerald-400">High-Trust TLD</span>}
                          {d.isInsecureHttp && <span className="text-[11px] text-rose-400">HTTP</span>}
                          {!d.isHighTrustTld && !d.isInsecureHttp && <span className="text-slate-600">—</span>}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300 max-w-[200px] truncate">{d.sampleAnchor || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Social Profiles & Brand Verification */}
      {subTab === 'social' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Detected Official Social Profiles</h3>
              {offPage.socialProfiles.length === 0 ? (
                <p className="text-xs text-slate-400">No linked social profiles detected in HTML, meta tags, or JSON-LD sameAs.</p>
              ) : (
                <div className="divide-y divide-slate-800/60 text-xs">
                  {offPage.socialProfiles.map((sp, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-100">
                          {sp.platform} <span className="text-[10px] text-slate-500 ml-1">({sp.source})</span>
                        </div>
                        <a
                          href={safeHref(sp.url) || undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[11px] text-cyan-300 hover:underline truncate block"
                        >
                          {sp.url}
                        </a>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Search &amp; Domain Verification Tags</h3>
              <div className="divide-y divide-slate-800/60 text-xs">
                {offPage.verifications.map((v) => (
                  <div key={v.key} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-300">{v.provider}</span>
                    <BoolBadge ok={v.present} yesLabel="Verified tag" noLabel="Not found" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Syndication Feeds &amp; Ecosystem</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">OpenSearch Description</span>
                  <BoolBadge ok={offPage.hasOpenSearch} />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Web App Manifest</span>
                  <BoolBadge ok={offPage.hasWebManifest} />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">rel="me" Identity Links</span>
                  <span className="font-mono text-slate-200">{offPage.relMeLinks.length}</span>
                </div>
                {offPage.feeds.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    {offPage.feeds.map((f, i) => (
                      <div key={i} className="font-mono text-[11px] text-cyan-300 truncate">
                        [{f.type}] {f.title} — {f.href}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">JSON-LD sameAs Entity URLs</h3>
              {offPage.sameAsUrls.length === 0 ? (
                <p className="text-slate-500">No sameAs URLs found in structured data.</p>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {offPage.sameAsUrls.map((u, i) => (
                    <div key={i} className="font-mono text-[11px] text-cyan-300 truncate">{u}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Trust Files & DNS Brand Trust */}
      {subTab === 'trust' && (
        <div className="space-y-4">
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">Brand Email Authentication (DNS Trust)</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-200">SPF Record (TXT)</span>
                  <BoolBadge ok={offPage.emailTrust.hasSpf} yesLabel="Valid tag" noLabel="Missing" />
                </div>
                <p className="font-mono text-[11px] text-slate-400 break-all">{offPage.emailTrust.spfRecord || 'Not detected in root TXT records'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-200">DMARC Record (_dmarc TXT)</span>
                  <BoolBadge ok={offPage.emailTrust.hasDmarc} yesLabel="Configured" noLabel="Missing" />
                </div>
                <p className="font-mono text-[11px] text-slate-400 break-all">{offPage.emailTrust.dmarcRecord || 'Not detected at _dmarc subdomain'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex justify-between">
                <span className="font-medium text-slate-200">MX Mail Servers</span>
                <span className="font-mono text-slate-300">{offPage.emailTrust.mxCount} record(s)</span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex justify-between">
                <span className="font-medium text-slate-200">CAA Certificate Policy</span>
                <BoolBadge ok={offPage.emailTrust.hasCaa} />
              </div>
            </div>
          </div>

          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Public Discovery &amp; Trust Files</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {offPage.discoveryFiles.map((f) => (
                <div key={f.path} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-cyan-300">{f.path}</span>
                    <BoolBadge ok={f.found} yesLabel={`Found (${f.status})`} noLabel={`Missing (${f.status || 'N/A'})`} />
                  </div>
                  {f.found && f.preview && (
                    <pre className="p-2 rounded-lg bg-slate-950 text-[10px] font-mono text-slate-400 max-h-28 overflow-auto whitespace-pre-wrap">
                      {f.preview}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Backlinks & Research Hub */}
      {subTab === 'research' && (
        <div className="space-y-5">
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">External Off-Page Index Metrics (Never Fabricated)</h3>
              <p className="text-xs text-slate-400 mt-1">
                Direct browser scans cannot inspect third-party web-wide backlink indexes. These metrics always show honest external requirements.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {offPage.externalDataRequired.map((item) => (
                <div key={item.metric} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1">
                  <div className="text-slate-200 font-medium">{item.metric}</div>
                  <div className="text-amber-300 font-medium">{item.status}</div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">One-Click Off-Page Research Launchers</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {offPage.researchLinks.map((rl) => (
                <a
                  key={rl.label}
                  href={safeHref(rl.url) || undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-cyan-400/50 transition-colors"
                >
                  <div>
                    <div className="font-medium text-slate-100">{rl.label}</div>
                    <div className="text-[10px] text-slate-500">{rl.category}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                </a>
              ))}
            </div>
            <div className="pt-1 flex items-center gap-2">
              <CopyButton
                text={`site:${report.domain} | "${report.domain}" -site:${report.domain}`}
                label="Copy Google Research Operators"
              />
            </div>
          </div>

          {/* Optional BYO APIs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Optional OpenPageRank Check</h3>
                  <p className="text-[11px] text-slate-400">Uses your optional free OpenPageRank key from Settings.</p>
                </div>
                <button
                  type="button"
                  onClick={runOpenPageRankCheck}
                  disabled={oprLoading}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-violet-500/20 border border-violet-400/40 text-violet-200 hover:bg-violet-500/30 cursor-pointer disabled:opacity-50"
                >
                  {oprLoading ? 'Checking...' : 'Fetch PageRank'}
                </button>
              </div>
              {oprError && <p className="text-xs text-rose-400">{oprError}</p>}
              {oprData && (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-slate-400">PageRank (0–10)</div>
                    <div className="font-mono text-sm font-semibold text-cyan-300">{oprData.pageRankDecimal ?? 'N/A'}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-slate-400">Integer</div>
                    <div className="font-mono text-sm font-semibold text-slate-200">{oprData.pageRankInteger ?? 'N/A'}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-slate-400">Global Rank</div>
                    <div className="font-mono text-sm font-semibold text-emerald-300">{oprData.rank || 'N/A'}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Optional PageSpeed / CrUX Check</h3>
                  <p className="text-[11px] text-slate-400">Uses your optional PageSpeed API key from Settings.</p>
                </div>
                <button
                  type="button"
                  onClick={runPageSpeedCheck}
                  disabled={psiLoading}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 cursor-pointer disabled:opacity-50"
                >
                  {psiLoading ? 'Checking...' : 'Run Field Check'}
                </button>
              </div>
              {psiError && <p className="text-xs text-rose-400">{psiError}</p>}
              {psiData && (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-slate-400">LH Perf / SEO</div>
                    <div className="font-mono text-sm font-semibold text-emerald-300">
                      {psiData.performanceScore ?? '—'} / {psiData.seoScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-slate-400">CrUX LCP</div>
                    <div className="font-mono text-sm font-semibold text-cyan-300">{psiData.lcp}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                    <div className="text-slate-400">CLS / INP</div>
                    <div className="font-mono text-xs font-semibold text-slate-200">{psiData.cls} / {psiData.inp}</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
