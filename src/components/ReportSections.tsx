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
  Bookmark,
  Check,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AnalysisReport, AppSettings, PriorityLevel } from '../engine/types';
import { exportBrokenLinksCsv, exportRecommendationsMarkdown } from '../engine/exports';
import { CopyButton, StatusLabel, safeHref } from './BrandMark';

function downloadText(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function HostingDnsSslSection({ report }: { report: AnalysisReport }) {
  const { hosting, dns, rdap, security, redirectChain, responseHeaders } = report;
  const dnsTypes = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA'];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Domain &amp; Hosting Signals</h3>
          <dl className="divide-y divide-slate-800/70 text-xs">
            {[
              ['Domain', report.domain],
              ['Protocol', report.protocol],
              ['Final URL', report.finalUrl],
              ['HTTP Status', String(report.statusCode)],
              ['Web Server', hosting.webServer],
              ['CDN', hosting.cdn],
              ['Hosting Provider', hosting.hostingProvider],
              ['Reverse Proxy', hosting.reverseProxy],
              ['DNS Provider', hosting.dnsProvider],
              ['Server Technology', hosting.serverTech],
              ['IP Addresses', hosting.ipAddresses.length > 0 ? hosting.ipAddresses.join(', ') : 'Unavailable'],
            ].map(([k, v]) => (
              <div key={k} className="py-2 flex items-start justify-between gap-4">
                <dt className="text-slate-400 shrink-0">{k}</dt>
                <dd className="text-slate-200 font-mono text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="text-[11px] text-slate-400 pt-1 space-y-1">
            {hosting.notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">SSL / TLS Certificate</h3>
            {security.ssl ? (
              <dl className="divide-y divide-slate-800/70 text-xs">
                {[
                  ['Authorized', security.ssl.authorized ? 'Yes' : `No (${security.ssl.authorizationError || 'Error'})`],
                  ['Protocol', security.ssl.protocol || 'Unavailable'],
                  ['Cipher', security.ssl.cipher || 'Unavailable'],
                  ['Issuer', security.ssl.issuer || 'Unavailable'],
                  ['Subject', security.ssl.subject || 'Unavailable'],
                  ['Valid From', security.ssl.validFrom ? new Date(security.ssl.validFrom).toLocaleDateString() : 'Unavailable'],
                  ['Expires', security.ssl.validTo ? `${new Date(security.ssl.validTo).toLocaleDateString()} (${security.ssl.daysRemaining}d remaining)` : 'Unavailable'],
                ].map(([k, v]) => (
                  <div key={k} className="py-2 flex items-start justify-between gap-4">
                    <dt className="text-slate-400">{k}</dt>
                    <dd className="text-slate-200 font-mono text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-slate-400 leading-relaxed">{security.sslSourceNote}</p>
            )}
          </div>

          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Domain Registration (RDAP)</h3>
            {rdap.ok ? (
              <dl className="divide-y divide-slate-800/70 text-xs">
                {[
                  ['Registrar', rdap.registrar || 'Unavailable'],
                  ['Created', rdap.created ? new Date(rdap.created).toLocaleDateString() : 'Unavailable'],
                  ['Expires', rdap.expires ? new Date(rdap.expires).toLocaleDateString() : 'Unavailable'],
                  ['Updated', rdap.updated ? new Date(rdap.updated).toLocaleDateString() : 'Unavailable'],
                  ['Nameservers', rdap.nameservers?.length ? rdap.nameservers.join(', ') : 'Unavailable'],
                ].map(([k, v]) => (
                  <div key={k} className="py-2 flex items-start justify-between gap-4">
                    <dt className="text-slate-400 shrink-0">{k}</dt>
                    <dd className="text-slate-200 font-mono text-right break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-slate-400">
                {rdap.error || 'Public RDAP registration data was unavailable for this domain.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* DNS Records */}
      <div className="rounded-xl p-5 glass-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-100">DNS Records</h3>
          <span className="text-xs text-slate-400">{dns.provider || 'DNS-over-HTTPS'}</span>
        </div>
        {dns.ok ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {dnsTypes.map((type) => {
              const list = dns.records[type] || [];
              return (
                <div key={type} className="rounded-lg bg-slate-900/60 border border-slate-800/80 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-cyan-300">{type}</span>
                    <span className="text-slate-500 tabular-nums">{list.length} record(s)</span>
                  </div>
                  {list.length === 0 ? (
                    <p className="text-[11px] text-slate-500">Not detected</p>
                  ) : (
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {list.map((rec, i) => (
                        <p key={i} className="font-mono text-[11px] text-slate-300 break-all">
                          {rec.data}
                          {rec.ttl ? <span className="text-slate-500"> (TTL {rec.ttl})</span> : null}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">{dns.error || 'DNS records unavailable.'}</p>
        )}
      </div>

      {/* Redirect Chain & Raw Headers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Redirect Chain</h3>
          {redirectChain.length === 0 ? (
            <p className="text-xs text-slate-400">No redirects — resolved directly with HTTP {report.statusCode}.</p>
          ) : (
            <div className="space-y-2 text-xs font-mono">
              {redirectChain.map((h, i) => (
                <div key={i} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 space-y-1">
                  <span className="text-amber-300">HTTP {h.status}</span>
                  <p className="text-slate-300 break-all">{h.url}</p>
                  <p className="text-cyan-300 break-all">→ {h.location}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">HTTP Response Headers</h3>
            <CopyButton
              text={Object.entries(responseHeaders)
                .map(([k, v]) => `${k}: ${v}`)
                .join('\n')}
              label="Copy Headers"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 text-[11px] font-mono">
            {Object.entries(responseHeaders).map(([k, v]) => (
              <div key={k} className="py-1.5 flex gap-3 justify-between">
                <span className="text-cyan-300/90 shrink-0">{k}</span>
                <span className="text-slate-300 text-right break-all">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SeoMetaContentSection({ report }: { report: AnalysisReport }) {
  const { seo, crawlPages, crawlStats } = report;
  const seoChecks = report.checks.filter((c) => c.category === 'seo' || c.category === 'technical' || c.category === 'content');
  const [subTab, setSubTab] = useState<'checks' | 'content' | 'crawl' | 'robots'>('checks');
  const [crawlFilter, setCrawlFilter] = useState<'all' | 'issues' | 'failed'>('all');

  const filteredPages = crawlPages.filter((p) => {
    if (crawlFilter === 'failed') return p.status >= 400 || p.status === 0;
    if (crawlFilter === 'issues') return p.issues.length > 0;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-slate-900/70 border border-slate-800/80 w-fit">
        {(
          [
            ['checks', `SEO & Technical (${seoChecks.length})`],
            ['content', 'Keywords & Content'],
            ['crawl', `Crawled Pages (${crawlPages.length})`],
            ['robots', 'Robots & Sitemap'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === id ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'checks' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Meta Robots / X-Robots-Tag</div>
              <div className="font-mono text-slate-200 truncate">
                {seo.metaRobots || 'Not set'} · {seo.xRobotsTag || 'No header'}
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Hreflang &amp; Pagination</div>
              <div className="font-mono text-slate-200">
                {seo.hreflang.length} hreflang · prev:{seo.paginationLinks.prev ? 'Yes' : 'No'} · next:{seo.paginationLinks.next ? 'Yes' : 'No'}
              </div>
            </div>
            <div className="rounded-xl p-4 glass-panel space-y-1">
              <div className="text-slate-400">Social Metadata</div>
              <div className="font-mono text-slate-200">
                OG: {Object.keys(seo.openGraph).length} tags · Twitter: {Object.keys(seo.twitterCard).length} tags
              </div>
            </div>
          </div>

          <div className="rounded-xl glass-panel overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="text-left py-2.5 px-4">Check</th>
                  <th className="text-left py-2.5 px-3">Status</th>
                  <th className="text-left py-2.5 px-3">Detected Value</th>
                  <th className="text-left py-2.5 px-3">Recommended</th>
                  <th className="text-left py-2.5 px-4">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {seoChecks.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/35 align-top">
                    <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                      {c.label}
                      {c.charCount !== undefined && (
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">{c.charCount} chars</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <StatusLabel status={c.status} />
                    </td>
                    <td className="py-3 px-3 text-slate-300 max-w-xs break-words">{c.value}</td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">{c.recommended}</td>
                    <td className="py-3 px-4 text-slate-400 max-w-sm">
                      <p>{c.description}</p>
                      {c.status !== 'pass' && c.solution && (
                        <p className="text-cyan-300/90 mt-1">{c.solution}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'content' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {[
              ['Word Count', String(seo.wordCount)],
              ['Paragraphs', String(seo.paragraphCount)],
              ['Readability', seo.wordCount >= 15 ? `${seo.readabilityScore}/100 (${seo.readabilityLabel})` : 'N/A'],
              ['Text-to-HTML Ratio', `${seo.textToHtmlRatio}%`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl p-4 glass-panel">
                <div className="text-xs text-slate-400">{k}</div>
                <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums mt-1">{v}</div>
              </div>
            ))}
          </div>

          {seo.keywords.length > 0 && (
            <div className="rounded-xl p-5 glass-panel overflow-x-auto space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">Target Keyword Matrix</h3>
                <span className="text-[11px] text-slate-400">Natural usage recommended (avoid stuffing &gt; 3%)</span>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="text-left py-2 pr-3">Keyword</th>
                    <th className="text-left py-2 px-2">Role</th>
                    <th className="text-center py-2 px-2">Title</th>
                    <th className="text-center py-2 px-2">Meta</th>
                    <th className="text-center py-2 px-2">H1</th>
                    <th className="text-center py-2 px-2">H2</th>
                    <th className="text-right py-2 px-2">Count</th>
                    <th className="text-right py-2 px-2">Density</th>
                    <th className="text-left py-2 pl-3">Intent Hint</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {seo.keywords.map((kw) => (
                    <tr key={kw.keyword}>
                      <td className="py-2 pr-3 font-medium text-slate-100">{kw.keyword}</td>
                      <td className="py-2 px-2 text-slate-400">{kw.isPrimary ? 'Primary' : 'Secondary'}</td>
                      <td className={`py-2 px-2 text-center ${kw.inTitle ? 'text-emerald-400' : 'text-slate-600'}`}>{kw.inTitle ? 'Yes' : 'No'}</td>
                      <td className={`py-2 px-2 text-center ${kw.inMetaDesc ? 'text-emerald-400' : 'text-slate-600'}`}>{kw.inMetaDesc ? 'Yes' : 'No'}</td>
                      <td className={`py-2 px-2 text-center ${kw.inH1 ? 'text-emerald-400' : 'text-slate-600'}`}>{kw.inH1 ? 'Yes' : 'No'}</td>
                      <td className={`py-2 px-2 text-center ${kw.inH2 ? 'text-emerald-400' : 'text-slate-600'}`}>{kw.inH2 ? 'Yes' : 'No'}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{kw.occurrences}</td>
                      <td className={`py-2 px-2 text-right font-mono tabular-nums ${kw.densityPercent > 3 ? 'text-amber-400' : 'text-slate-200'}`}>
                        {kw.densityPercent}%
                      </td>
                      <td className="py-2 pl-3 text-slate-400">{kw.intentHint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Top Visible &amp; Related Terms</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={seo.topTerms.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis dataKey="term" type="category" width={90} tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                    <Bar dataKey="count" fill="#22d3ee" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl p-5 glass-panel space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">Heading Outline ({seo.headings.length})</h3>
              <div className="max-h-52 overflow-y-auto space-y-1.5 text-xs">
                {seo.headings.length === 0 ? (
                  <p className="text-slate-400">No headings detected.</p>
                ) : (
                  seo.headings.slice(0, 40).map((h, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2"
                      style={{ paddingLeft: `${(h.level - 1) * 12}px` }}
                    >
                      <span className="font-mono text-[11px] text-violet-300 shrink-0">H{h.level}</span>
                      <span className="text-slate-300 truncate">{h.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'crawl' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Pages Analyzed</div>
              <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums mt-1">{crawlStats.pagesAnalyzed}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Failed Pages</div>
              <div className="font-mono text-lg font-semibold text-rose-400 tabular-nums mt-1">{crawlStats.pagesFailed}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Duplicate Titles</div>
              <div className="font-mono text-lg font-semibold text-amber-400 tabular-nums mt-1">{crawlStats.duplicateTitles.length}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Dup Descriptions</div>
              <div className="font-mono text-lg font-semibold text-amber-400 tabular-nums mt-1">{crawlStats.duplicateDescriptions.length}</div>
            </div>
            <div className="rounded-xl p-4 glass-panel">
              <div className="text-slate-400">Orphan Candidates</div>
              <div className="font-mono text-lg font-semibold text-sky-400 tabular-nums mt-1">{crawlStats.orphanCandidates.length}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', `All Pages (${crawlPages.length})`],
              ['issues', 'Pages with Issues'],
              ['failed', `Failed (${crawlStats.pagesFailed})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCrawlFilter(id)}
                className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                  crawlFilter === id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200' : 'border-slate-800 bg-slate-900/60 text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rounded-xl glass-panel overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="text-left py-2.5 px-4">URL</th>
                  <th className="text-right py-2.5 px-2">Depth</th>
                  <th className="text-right py-2.5 px-2">HTTP</th>
                  <th className="text-left py-2.5 px-3">Title</th>
                  <th className="text-right py-2.5 px-2">Words</th>
                  <th className="text-right py-2.5 px-2">TTFB</th>
                  <th className="text-left py-2.5 px-4">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredPages.map((p) => (
                  <tr key={p.url} className="hover:bg-slate-800/35">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-cyan-300 max-w-[260px] truncate">{p.url}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">{p.depth}</td>
                    <td className={`py-2.5 px-2 text-right font-mono tabular-nums ${p.status >= 400 || p.status === 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {p.status || 'ERR'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-200 max-w-[220px] truncate">{p.title || '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{p.wordCount}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{p.ttfbMs !== null ? `${p.ttfbMs}ms` : '—'}</td>
                    <td className="py-2.5 px-4 text-amber-300/90 max-w-[220px] truncate">
                      {p.issues.length > 0 ? p.issues.join(', ') : 'Clean'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(crawlStats.duplicateTitles.length > 0 || crawlStats.duplicateDescriptions.length > 0 || crawlStats.canonicalConflicts.length > 0 || crawlStats.orphanCandidates.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {crawlStats.duplicateTitles.length > 0 && (
                <div className="rounded-xl p-4 glass-panel space-y-2">
                  <h4 className="font-semibold text-amber-300">Duplicate Titles</h4>
                  {crawlStats.duplicateTitles.map((d, i) => (
                    <div key={i} className="space-y-0.5 border-b border-slate-800/60 pb-2 last:border-0">
                      <p className="text-slate-200">{d.value}</p>
                      <p className="font-mono text-[11px] text-slate-400 break-all">{d.urls.join(' · ')}</p>
                    </div>
                  ))}
                </div>
              )}
              {crawlStats.duplicateDescriptions.length > 0 && (
                <div className="rounded-xl p-4 glass-panel space-y-2">
                  <h4 className="font-semibold text-amber-300">Duplicate Meta Descriptions</h4>
                  {crawlStats.duplicateDescriptions.map((d, i) => (
                    <div key={i} className="space-y-0.5 border-b border-slate-800/60 pb-2 last:border-0">
                      <p className="text-slate-200 line-clamp-2">{d.value}</p>
                      <p className="font-mono text-[11px] text-slate-400 break-all">{d.urls.join(' · ')}</p>
                    </div>
                  ))}
                </div>
              )}
              {crawlStats.canonicalConflicts.length > 0 && (
                <div className="rounded-xl p-4 glass-panel space-y-2">
                  <h4 className="font-semibold text-amber-300">Canonical Conflicts</h4>
                  {crawlStats.canonicalConflicts.map((c, i) => (
                    <div key={i} className="font-mono text-[11px] text-slate-300 space-y-0.5">
                      <p className="truncate">{c.url}</p>
                      <p className="text-cyan-300 truncate">→ canonical: {c.canonical}</p>
                    </div>
                  ))}
                </div>
              )}
              {crawlStats.orphanCandidates.length > 0 && (
                <div className="rounded-xl p-4 glass-panel space-y-2">
                  <h4 className="font-semibold text-sky-300">Sitemap Orphan Candidates</h4>
                  <div className="max-h-40 overflow-y-auto font-mono text-[11px] text-slate-300 space-y-1">
                    {crawlStats.orphanCandidates.map((u) => (
                      <p key={u} className="truncate">{u}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'robots' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">robots.txt</h3>
            <p className="text-xs text-slate-400">
              {seo.robotsTxt.found
                ? `HTTP ${seo.robotsTxt.status} · Root crawl allowed: ${seo.robotsTxt.allowsRoot ? 'Yes' : 'No'} · Disallow rules: ${seo.robotsTxt.disallowPaths?.length ?? 0}`
                : 'Not detected at domain root.'}
            </p>
            {seo.robotsTxt.contentPreview && (
              <pre className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-60">
                {seo.robotsTxt.contentPreview}
              </pre>
            )}
          </div>
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">sitemap.xml</h3>
            <p className="text-xs text-slate-400">
              {seo.sitemapXml.found
                ? `Found at ${seo.sitemapXml.url} · ${seo.sitemapXml.urlCount} URL(s) detected`
                : 'No XML sitemap discovered.'}
            </p>
            {seo.sitemapXml.sampleUrls.length > 0 && (
              <div className="max-h-60 overflow-y-auto space-y-1 text-[11px] font-mono text-cyan-300/90">
                {seo.sitemapXml.sampleUrls.map((u) => (
                  <p key={u} className="truncate">{u}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function OptimizationCenterSection({
  report,
  settings,
  onToggleFixed,
  onRecheck,
  onSaveWorkspace,
}: {
  report: AnalysisReport;
  settings: AppSettings;
  onToggleFixed: (id: string) => void;
  onRecheck: () => void;
  onSaveWorkspace: () => void;
}) {
  const [selectedCode, setSelectedCode] = useState<keyof AnalysisReport['generatedCode']>('openGraphTags');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [aiPrompt, setAiPrompt] = useState('Suggest an improved SEO title, meta description, and top 3 priority fixes.');
  const [aiOutput, setAiOutput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const codeOptions: Array<{ id: keyof AnalysisReport['generatedCode']; label: string; ext: string }> = [
    { id: 'titleTag', label: 'SEO Title', ext: 'html' },
    { id: 'metaDescriptionTag', label: 'Meta Description', ext: 'html' },
    { id: 'canonicalTag', label: 'Canonical Tag', ext: 'html' },
    { id: 'robotsTag', label: 'Robots Meta', ext: 'html' },
    { id: 'viewportTag', label: 'Viewport Tag', ext: 'html' },
    { id: 'htmlLangTag', label: 'HTML Lang', ext: 'html' },
    { id: 'openGraphTags', label: 'Open Graph', ext: 'html' },
    { id: 'twitterCardTags', label: 'Twitter Card', ext: 'html' },
    { id: 'imageAltSnippets', label: 'Image ALT Fixes', ext: 'html' },
    { id: 'organizationSchema', label: 'Organization Schema', ext: 'json' },
    { id: 'localBusinessSchema', label: 'LocalBusiness Schema', ext: 'json' },
    { id: 'articleSchema', label: 'Article Schema', ext: 'json' },
    { id: 'breadcrumbSchema', label: 'Breadcrumb Schema', ext: 'json' },
    { id: 'faqSchema', label: 'FAQ Schema', ext: 'json' },
    { id: 'productSchema', label: 'Product Schema', ext: 'json' },
  ];

  const activeCodeMeta = codeOptions.find((o) => o.id === selectedCode)!;
  const activeCode = report.generatedCode[selectedCode];
  const filteredActions = report.actions.filter((a) => priorityFilter === 'all' || a.priority === priorityFilter);

  const priorityColors: Record<PriorityLevel, string> = {
    critical: 'text-rose-400',
    high: 'text-orange-400',
    medium: 'text-amber-400',
    low: 'text-sky-400',
    passed: 'text-emerald-400',
  };

  const runOptionalAi = async () => {
    const { apiKey, provider, model, endpoint } = settings.aiAssistant;
    if (!settings.aiAssistant.enabled || !apiKey.trim()) {
      setAiError('Enable the optional AI SEO Assistant and enter your own API key under Settings.');
      return;
    }
    setAiError('');
    setAiLoading(true);
    try {
      const summaryContext = `Domain: ${report.domain}\nTitle: ${report.seo.title}\nMeta Description: ${report.seo.metaDescription}\nH1: ${report.seo.h1s.join(' | ')}\nWord Count: ${report.seo.wordCount}\nTop Issues: ${report.actions.filter((a) => a.priority !== 'passed').slice(0, 6).map((a) => `${a.priority}: ${a.title} (${a.currentCondition})`).join('; ')}`;
      if (provider === 'gemini') {
        const res = await fetch(
          `${endpoint.replace(/\/$/, '')}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `You are a concise SEO specialist. Given this audit data:\n${summaryContext}\n\nRequest: ${aiPrompt}` }] }],
            }),
          }
        );
        const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
        if (!res.ok) throw new Error(data.error?.message || `AI endpoint returned HTTP ${res.status}`);
        setAiOutput(data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response text received.');
      } else {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: 'You are a concise technical SEO specialist.' },
              { role: 'user', content: `${summaryContext}\n\n${aiPrompt}` },
            ],
          }),
        });
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
        if (!res.ok) throw new Error(data.error?.message || `AI endpoint returned HTTP ${res.status}`);
        setAiOutput(data.choices?.[0]?.message?.content || 'No response text received.');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Optional AI request failed.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Code Generator */}
      <div className="rounded-xl p-5 glass-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Automatic SEO Code Generator</h3>
            <p className="text-xs text-slate-400">
              Built from detected site data. Brackets [like this] mark fields requiring your input.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={activeCode} label="Copy Code" />
            <button
              type="button"
              onClick={() => downloadText(activeCode, `${report.domain}-${selectedCode}.${activeCodeMeta.ext}`)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-400/50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
            <button
              type="button"
              onClick={() => exportRecommendationsMarkdown(report)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/10 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download All (.md)
            </button>
            <button
              type="button"
              onClick={onSaveWorkspace}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-violet-500/40 text-violet-200 hover:bg-violet-500/10 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save to Workspace
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {codeOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedCode(opt.id)}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                selectedCode === opt.id
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <pre className="p-4 rounded-lg bg-slate-950/80 border border-slate-800/90 font-mono text-xs text-cyan-200 overflow-x-auto leading-relaxed">
          {activeCode}
        </pre>
      </div>

      {/* Optional AI SEO Assistant (BYO Key only) */}
      <div className="rounded-xl p-5 glass-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-400" />
            <h3 className="text-sm font-semibold text-slate-100">Optional AI SEO Assistant (BYO Key)</h3>
          </div>
          <span className="text-xs text-slate-400">
            {settings.aiAssistant.enabled && settings.aiAssistant.apiKey
              ? `Ready (${settings.aiAssistant.provider})`
              : 'Disabled until configured in Settings'}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            disabled={!settings.aiAssistant.enabled}
            className="flex-1 px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-xs text-slate-100 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={runOptionalAi}
            disabled={aiLoading || !settings.aiAssistant.enabled || !settings.aiAssistant.apiKey}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {aiLoading ? 'Generating...' : 'Ask AI Assistant'}
          </button>
        </div>
        {aiError && <p className="text-xs text-rose-400">{aiError}</p>}
        {aiOutput && (
          <pre className="p-3.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
            {aiOutput}
          </pre>
        )}
      </div>

      {/* Action Checklist */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-100">
            SEO Optimization Actions ({report.actions.filter((a) => a.fixed).length}/{report.actions.length} marked fixed)
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'critical', 'high', 'medium', 'low', 'passed'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`px-2.5 py-1 text-xs rounded-md capitalize cursor-pointer ${
                  priorityFilter === p
                    ? 'bg-violet-500/20 text-violet-200 border border-violet-400/50'
                    : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredActions.map((a) => (
            <div key={a.id} className={`rounded-xl p-4 glass-panel space-y-2.5 ${a.fixed ? 'opacity-65' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold uppercase ${priorityColors[a.priority]}`}>{a.priority}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400 capitalize">{a.category}</span>
                  </div>
                  <h4 className={`text-sm font-semibold ${a.fixed ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                    {a.title}
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {a.codeExample && <CopyButton text={a.codeExample} label="Copy Solution" />}
                  {a.recheckable && (
                    <button
                      type="button"
                      onClick={onRecheck}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-700 text-slate-300 hover:border-cyan-400/50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Recheck
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleFixed(a.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                      a.fixed
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 text-slate-300 hover:border-emerald-400/50'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {a.fixed ? 'Fixed' : 'Mark Fixed'}
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-400">
                <span className="text-slate-300 font-medium">Detected:</span> {a.currentCondition}
              </p>
              <p className="text-xs text-slate-400">
                <span className="text-slate-300 font-medium">Why it matters:</span> {a.whyItMatters}
              </p>
              <p className="text-xs text-slate-400">
                <span className="text-slate-300 font-medium">Solution:</span> {a.solution}
              </p>
              {a.codeExample && (
                <pre className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/80 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                  {a.codeExample}
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StructuredDataSection({ report }: { report: AnalysisReport }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Structured Data Analyzer</h3>
          <p className="text-xs text-slate-400">
            Detected {report.structuredData.length} schema item(s) (JSON-LD, Microdata, RDFa).
          </p>
        </div>
        <CopyButton text={report.generatedCode.organizationSchema} label="Copy Organization Template" />
      </div>

      {report.structuredData.length === 0 ? (
        <div className="rounded-xl p-8 glass-panel text-center space-y-2">
          <p className="text-sm text-slate-200">No structured data detected on this page.</p>
          <p className="text-xs text-slate-400">
            Open the Action Center to generate ready-to-paste JSON-LD templates.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {report.structuredData.map((item, i) => (
            <div key={i} className="rounded-xl p-4 glass-panel space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-cyan-300 font-semibold">{item.format}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-100 font-medium">{item.type}</span>
                  <span className="text-slate-600">·</span>
                  <span className={item.valid ? 'text-emerald-400' : 'text-rose-400'}>
                    {item.valid ? 'Valid syntax' : 'Invalid JSON'}
                  </span>
                  {item.duplicate && <span className="text-amber-400">· Duplicate type</span>}
                </div>
                <div className="flex items-center gap-2">
                  <CopyButton text={item.raw} label="Copy" />
                  <button
                    type="button"
                    onClick={() => downloadText(item.raw, `${report.domain}-schema-${i + 1}.json`, 'application/json')}
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-700 text-slate-300 hover:border-cyan-400/50 cursor-pointer"
                  >
                    Download
                  </button>
                </div>
              </div>
              {item.missingRecommended.length > 0 && (
                <p className="text-xs text-amber-300">
                  Missing recommended properties: {item.missingRecommended.join(', ')}
                </p>
              )}
              {item.warnings.map((w, wi) => (
                <p key={wi} className="text-xs text-slate-400">{w}</p>
              ))}
              <pre className="p-3 rounded-lg bg-slate-950/70 border border-slate-800/80 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-56">
                {item.raw}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SpeedMobileSection({ report }: { report: AnalysisReport }) {
  const { performance, mobile } = report;
  const timingData = [
    { name: 'DNS', ms: performance.timing.dnsMs ?? 0 },
    { name: 'Connect', ms: performance.timing.connectMs ?? 0 },
    { name: 'TTFB', ms: performance.timing.ttfbMs ?? 0 },
    { name: 'Total', ms: performance.timing.totalMs ?? 0 },
  ].filter((t) => t.ms > 0);

  const resourceChartData = [
    { name: 'Scripts', count: performance.scriptsCount },
    { name: 'CSS', count: performance.stylesheetsCount },
    { name: 'Images', count: performance.imagesCount },
    { name: 'Fonts', count: performance.fontsCount },
    { name: '3rd Party', count: performance.thirdPartyHosts.length },
  ];

  const perfRecs: string[] = [];
  if (!performance.compression) perfRecs.push('Enable Brotli (br) or GZIP compression on HTML/CSS/JS responses.');
  if (!performance.cacheControl) perfRecs.push('Add Cache-Control headers for static assets and HTML caching policy.');
  if (performance.renderBlockingScripts > 0) perfRecs.push(`Defer or add async to ${performance.renderBlockingScripts} render-blocking script(s) in <head>.`);
  if (performance.imagesCount > 1 && performance.lazyImagesCount === 0) perfRecs.push('Add loading="lazy" to below-the-fold images.');
  if (performance.imagesCount > 0 && performance.modernImageFormatCount < performance.imagesCount) perfRecs.push('Convert legacy PNG/JPEG assets to WebP or AVIF.');
  if (performance.thirdPartyHosts.length > 5) perfRecs.push(`Audit ${performance.thirdPartyHosts.length} third-party hosts and remove unused trackers/widgets.`);

  return (
    <div className="space-y-5">
      <div className="rounded-xl p-4 glass-panel text-xs text-amber-200/90">
        {performance.dataKind === 'lab-single-session'
          ? 'Lab single-session observation collected from your open Chrome tab. Real-world CrUX field data requires an optional PageSpeed Insights API key.'
          : 'Single HTTP probe timing only. Install the Chrome Extension and inspect an open tab to collect live FCP, LCP, CLS, transfer sizes, overflow, and touch-target measurements.'}
      </div>

      {/* Core Web Vitals Lab Panel */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        {[
          ['FCP (Lab)', performance.liveTelemetry?.fcpMs != null ? `${performance.liveTelemetry.fcpMs} ms` : 'Unavailable'],
          ['LCP (Lab)', performance.liveTelemetry?.lcpMs != null ? `${performance.liveTelemetry.lcpMs} ms` : 'Unavailable'],
          ['CLS (Lab)', performance.liveTelemetry?.cls != null ? String(performance.liveTelemetry.cls) : 'Unavailable'],
          ['INP (Field)', 'Requires CrUX API'],
          ['TBT (Lab)', 'Unavailable'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl p-4 glass-panel">
            <div className="text-slate-400">{k}</div>
            <div className="font-mono text-sm font-semibold text-cyan-200 tabular-nums mt-1">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {[
          ['TTFB', performance.timing.ttfbMs !== null ? `${performance.timing.ttfbMs} ms` : 'Unavailable'],
          ['Total Load', performance.timing.totalMs !== null ? `${performance.timing.totalMs} ms` : 'Unavailable'],
          ['HTML Size', `${performance.htmlKb} KB`],
          ['Compression', performance.compression || 'Not detected'],
          ['Cache-Control', performance.cacheControl ? 'Present' : 'Not exposed'],
          ['ETag', performance.etag ? 'Present' : 'Not exposed'],
          ['Modern Images', `${performance.modernImageFormatCount}/${performance.imagesCount}`],
          ['HTTP/3 Hint', performance.httpVersionHint || 'Not advertised'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl p-4 glass-panel">
            <div className="text-xs text-slate-400">{k}</div>
            <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums mt-1 truncate">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Timing Breakdown (ms)</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timingData}>
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="ms" fill="#8b5cf6" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Resource Count Breakdown</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resourceChartData}>
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="count" fill="#22d3ee" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Mobile Compatibility Indicators</h3>
          <dl className="divide-y divide-slate-800/70 text-xs">
            {[
              ['Viewport Meta', mobile.hasViewport ? mobile.viewportContent : 'Missing'],
              ['Device Width Rule', mobile.hasDeviceWidth ? 'Yes' : 'No'],
              ['Zoom Allowed', mobile.blocksZoom ? 'Restricted' : 'Yes'],
              ['Responsive Images', `${mobile.responsiveImagesCount}/${mobile.totalImagesCount} with srcset/sizes`],
              ['Media Query Hints', mobile.mediaQueryHint ? 'Detected' : 'External CSS / N/A'],
              ['Apple Touch Icon', mobile.hasAppleTouchIcon ? 'Detected' : 'Not detected'],
              ['Live Horizontal Overflow', mobile.liveOverflow === null ? 'Unavailable (open tab required)' : mobile.liveOverflow ? 'Overflow detected' : 'None'],
              ['Small Touch Targets', mobile.smallTouchTargets === null ? 'Unavailable (open tab required)' : String(mobile.smallTouchTargets)],
            ].map(([k, v]) => (
              <div key={k} className="py-2 flex items-start justify-between gap-4">
                <dt className="text-slate-400">{k}</dt>
                <dd className="text-slate-200 font-mono text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Performance Recommendations</h3>
          {perfRecs.length === 0 ? (
            <p className="text-xs text-emerald-400">No major HTML/header performance warnings detected.</p>
          ) : (
            <ul className="space-y-2 text-xs text-slate-300 list-disc list-inside leading-relaxed">
              {perfRecs.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
          {performance.thirdPartyHosts.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80">
              <p className="text-[11px] text-slate-400 mb-1">Third-party hosts ({performance.thirdPartyHosts.length}):</p>
              <p className="text-[11px] font-mono text-slate-300 break-words">
                {performance.thirdPartyHosts.join(' · ')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SecurityHeadersSection({ report }: { report: AnalysisReport }) {
  const { security } = report;
  const secChecks = report.checks.filter((c) => c.category === 'security');

  return (
    <div className="space-y-4">
      <div className="rounded-xl glass-panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="text-left py-2.5 px-4">Security Check</th>
              <th className="text-left py-2.5 px-3">Status</th>
              <th className="text-left py-2.5 px-3">Detected Value</th>
              <th className="text-left py-2.5 px-4">Recommendation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {secChecks.map((c) => (
              <tr key={c.id} className="hover:bg-slate-800/35">
                <td className="py-3 px-4 font-medium text-slate-100">{c.label}</td>
                <td className="py-3 px-3"><StatusLabel status={c.status} /></td>
                <td className="py-3 px-3 font-mono text-[11px] text-slate-300 max-w-sm break-all">{c.value}</td>
                <td className="py-3 px-4 text-slate-400 max-w-sm">{c.solution || c.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {security.mixedContentUrls.length > 0 && (
        <div className="rounded-xl p-5 glass-panel space-y-2">
          <h3 className="text-sm font-semibold text-rose-300">Mixed Content URLs ({security.mixedContentUrls.length})</h3>
          <div className="text-xs font-mono text-slate-300 space-y-1 max-h-48 overflow-y-auto">
            {security.mixedContentUrls.map((u) => (
              <p key={u} className="break-all">{u}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function BrokenLinksSection({ report }: { report: AnalysisReport }) {
  const [filter, setFilter] = useState<'all' | 'broken' | 'redirect' | 'unverified' | 'internal' | 'external' | 'params'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'url' | 'status' | 'type'>('url');

  const filtered = useMemo(() => {
    const list = report.links.filter((l) => {
      if (filter === 'broken' && l.verdict !== 'broken') return false;
      if (filter === 'redirect' && l.verdict !== 'redirect') return false;
      if (filter === 'unverified' && l.verdict !== 'unverified' && l.verdict !== 'timeout') return false;
      if (filter === 'internal' && !l.isInternal) return false;
      if (filter === 'external' && l.isInternal) return false;
      if (filter === 'params' && !l.hasParams) return false;
      if (query && !l.url.toLowerCase().includes(query.toLowerCase()) && !l.text.toLowerCase().includes(query.toLowerCase())) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'status') return (b.status ?? -1) - (a.status ?? -1);
      if (sortBy === 'type') return Number(b.isInternal) - Number(a.isInternal);
      return a.url.localeCompare(b.url);
    });
  }, [report.links, filter, query, sortBy]);

  const brokenCount = report.links.filter((l) => l.verdict === 'broken').length;
  const unverifiedCount = report.links.filter((l) => l.verdict === 'unverified' || l.verdict === 'timeout').length;
  const paramCount = report.links.filter((l) => l.hasParams).length;

  const depthData = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of report.crawlPages) {
      map.set(p.depth, (map.get(p.depth) || 0) + 1);
    }
    return Array.from(map.entries()).map(([depth, pages]) => ({ name: `Depth ${depth}`, pages }));
  }, [report.crawlPages]);

  return (
    <div className="space-y-4">
      {depthData.length > 1 && (
        <div className="rounded-xl p-4 glass-panel">
          <h3 className="text-sm font-semibold text-slate-100 mb-2">Crawl Depth Distribution</h3>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depthData}>
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                <Bar dataKey="pages" fill="#22d3ee" radius={[6, 6, 0, 0]} maxBarSize={52} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All (${report.links.length})`],
              ['broken', `Broken (${brokenCount})`],
              ['redirect', 'Redirects'],
              ['unverified', `Unverified (${unverifiedCount})`],
              ['internal', 'Internal'],
              ['external', 'External'],
              ['params', `Params (${paramCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                filter === id
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'url' | 'status' | 'type')}
            className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
          >
            <option value="url">Sort: URL</option>
            <option value="status">Sort: HTTP Status</option>
            <option value="type">Sort: Internal First</option>
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter URLs"
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <button
            type="button"
            onClick={() => exportBrokenLinksCsv(report)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:border-cyan-400/50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="rounded-xl glass-panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="text-left py-2.5 px-4">URL</th>
              <th className="text-left py-2.5 px-2">Type</th>
              <th className="text-right py-2.5 px-2">HTTP</th>
              <th className="text-left py-2.5 px-3">Status</th>
              <th className="text-left py-2.5 px-4">Anchor Text</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.slice(0, 150).map((l) => {
              const href = safeHref(l.url);
              return (
                <tr key={l.url} className="hover:bg-slate-800/35">
                  <td className="py-2.5 px-4 max-w-[340px]">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[11px] text-cyan-300 hover:underline inline-flex items-center gap-1 truncate max-w-full"
                      >
                        <span className="truncate">{l.url}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-400 truncate block">{l.url}</span>
                    )}
                    {l.error && <div className="text-[11px] text-slate-500">{l.error}</div>}
                  </td>
                  <td className="py-2.5 px-2 text-slate-400">{l.isInternal ? 'Internal' : 'External'}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{l.status ?? '—'}</td>
                  <td
                    className={`py-2.5 px-3 capitalize font-medium ${
                      l.verdict === 'ok'
                        ? 'text-emerald-400'
                        : l.verdict === 'broken'
                          ? 'text-rose-400'
                          : l.verdict === 'redirect'
                            ? 'text-amber-400'
                            : 'text-slate-400'
                    }`}
                  >
                    {l.verdict}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 max-w-[200px] truncate">{l.text || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TechStackSection({ report }: { report: AnalysisReport }) {
  const [catFilter, setCatFilter] = useState('All');
  const [query, setQuery] = useState('');
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(report.technologies.map((t) => t.category)))],
    [report.technologies]
  );
  const filtered = report.technologies.filter(
    (t) =>
      (catFilter === 'All' || t.category === catFilter) &&
      (!query || t.name.toLowerCase().includes(query.toLowerCase()) || t.evidence.toLowerCase().includes(query.toLowerCase()))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Detected Technologies ({report.technologies.length})</h3>
          <p className="text-xs text-slate-400">
            Identified strictly from observable HTTP response headers and HTML signatures with supporting evidence.
          </p>
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tech..."
          className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
        />
      </div>

      {categories.length > 2 && (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                catFilter === cat ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200' : 'border-slate-800 bg-slate-900/60 text-slate-400'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl p-8 glass-panel text-center text-xs text-slate-400">
          No clear technology signatures matched your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((tech) => (
            <div key={tech.name} className="rounded-xl p-4 glass-panel space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-100">{tech.name}</h4>
                <span
                  className={`text-[11px] font-medium capitalize ${
                    tech.confidence === 'high'
                      ? 'text-emerald-400'
                      : tech.confidence === 'medium'
                        ? 'text-amber-400'
                        : 'text-slate-400'
                  }`}
                >
                  {tech.confidence}
                </span>
              </div>
              <div className="text-xs text-cyan-300/90">{tech.category}</div>
              <p className="text-[11px] font-mono text-slate-400 break-words">{tech.evidence}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AccessibilityImagesSection({ report }: { report: AnalysisReport }) {
  const { accessibility, images } = report;
  const [imgFilter, setImgFilter] = useState<'all' | 'missing' | 'empty' | 'eager' | 'legacy'>('all');

  const filteredImages = images.filter((img) => {
    if (imgFilter === 'missing') return img.alt === null;
    if (imgFilter === 'empty') return img.isEmptyAlt;
    if (imgFilter === 'eager') return !img.loading || img.loading.toLowerCase() !== 'lazy';
    if (imgFilter === 'legacy') return ['JPG', 'JPEG', 'PNG', 'GIF', 'BMP'].includes(img.format);
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {[
          ['Images Total', String(accessibility.imagesTotal)],
          ['Missing ALT', String(accessibility.imagesMissingAlt)],
          ['Empty Form Labels', `${accessibility.formInputsMissingLabel}/${accessibility.formInputsTotal}`],
          ['Empty Buttons / Links', `${accessibility.emptyButtons} / ${accessibility.emptyLinks}`],
          ['Heading Skips', String(accessibility.headingSkips)],
          ['ARIA Attributes', String(accessibility.ariaElementsCount)],
          ['Landmarks', accessibility.landmarks.length > 0 ? accessibility.landmarks.join(', ') : 'None'],
          ['Body Contrast (Live)', accessibility.bodyContrast !== null ? `${accessibility.bodyContrast}:1` : 'Open tab required'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl p-4 glass-panel">
            <div className="text-xs text-slate-400">{k}</div>
            <div className="font-mono text-base font-semibold text-slate-100 tabular-nums mt-1">{v}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl glass-panel overflow-x-auto">
        <div className="p-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-100">Image SEO Report ({images.length})</h3>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', 'All'],
              ['missing', 'Missing ALT'],
              ['empty', 'Empty ALT'],
              ['eager', 'Not Lazy'],
              ['legacy', 'PNG/JPG'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setImgFilter(id)}
                className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                  imgFilter === id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200' : 'border-slate-800 bg-slate-900/60 text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {filteredImages.length === 0 ? (
          <p className="p-6 text-xs text-slate-400">No images matched this filter.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="text-left py-2.5 px-4">Image Source</th>
                <th className="text-left py-2.5 px-2">Format</th>
                <th className="text-left py-2.5 px-2">Dimensions</th>
                <th className="text-left py-2.5 px-2">Srcset</th>
                <th className="text-left py-2.5 px-2">Loading</th>
                <th className="text-left py-2.5 px-3">ALT Text</th>
                <th className="text-left py-2.5 px-4">Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredImages.slice(0, 80).map((img, idx) => (
                <tr key={idx} className="hover:bg-slate-800/35">
                  <td className="py-2.5 px-4 font-mono text-[11px] text-cyan-300 max-w-[220px] truncate">{img.src}</td>
                  <td className="py-2.5 px-2 text-slate-300">{img.format}</td>
                  <td className="py-2.5 px-2 font-mono text-slate-400 tabular-nums">
                    {img.width && img.height ? `${img.width}×${img.height}` : '—'}
                  </td>
                  <td className="py-2.5 px-2 text-slate-400">{img.hasSrcset ? 'Yes' : 'No'}</td>
                  <td className="py-2.5 px-2 text-slate-400">{img.loading || 'eager'}</td>
                  <td className="py-2.5 px-3 max-w-[160px] truncate">
                    {img.alt === null ? (
                      <span className="text-rose-400 font-medium">Missing</span>
                    ) : img.isEmptyAlt ? (
                      <span className="text-slate-400">Empty</span>
                    ) : (
                      <span className="text-emerald-400">{img.alt}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4">
                    <CopyButton
                      text={`<img src="${img.src}" alt="${img.suggestedAlt.replace(/"/g, '&quot;')}" loading="lazy" />`}
                      label="Copy Fix"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function TrafficBacklinksSection({
  report,
  settings,
}: {
  report: AnalysisReport;
  settings: AppSettings;
}) {
  const [psiData, setPsiData] = useState<{
    performanceScore: number | null;
    seoScore: number | null;
    lcp: string;
    cls: string;
    inp: string;
  } | null>(null);
  const [psiLoading, setPsiLoading] = useState(false);
  const [psiError, setPsiError] = useState('');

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
        lighthouseResult?: {
          categories?: { performance?: { score?: number }; seo?: { score?: number } };
        };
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

  return (
    <div className="space-y-5">
      <div className="rounded-xl p-6 glass-panel space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-100">Traffic &amp; Backlinks Intelligence</h3>
          <p className="text-xs text-slate-400 mt-1">
            Website Analyser Pro never invents traffic statistics, backlink counts, referring domains, or domain authority.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            ['Estimated Monthly Traffic', 'Requires external data'],
            ['Organic Search Signals', 'Requires external data'],
            ['Backlink Count', 'Requires external data'],
            ['Referring Domains', 'Requires external data'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl p-4 bg-slate-900/60 border border-slate-800/80">
              <div className="text-xs text-slate-400">{k}</div>
              <div className="text-sm font-medium text-amber-300 mt-1.5">{v}</div>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
          Direct HTTP requests inside Chrome cannot observe private analytics or web-wide link graphs. To inspect verified traffic and backlink data, connect your own legitimate search-index provider (such as Google Search Console, Ahrefs, Semrush, or Moz).
        </p>
      </div>

      {/* Optional CrUX / PageSpeed Field Check */}
      <div className="rounded-xl p-6 glass-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Optional Google PageSpeed / CrUX Field Check</h3>
            <p className="text-xs text-slate-400">
              Uses your own optional PageSpeed Insights API key from Settings (never required for core audits).
            </p>
          </div>
          <button
            type="button"
            onClick={runPageSpeedCheck}
            disabled={psiLoading}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 cursor-pointer disabled:opacity-50"
          >
            {psiLoading ? 'Fetching Field Data...' : 'Run PageSpeed Field Check'}
          </button>
        </div>
        {psiError && <p className="text-xs text-rose-400">{psiError}</p>}
        {psiData && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            {[
              ['Lighthouse Perf', psiData.performanceScore !== null ? `${psiData.performanceScore}/100` : 'N/A'],
              ['Lighthouse SEO', psiData.seoScore !== null ? `${psiData.seoScore}/100` : 'N/A'],
              ['CrUX LCP (Field)', psiData.lcp],
              ['CrUX CLS (Field)', psiData.cls],
              ['CrUX INP (Field)', psiData.inp],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg p-3 bg-slate-900/70 border border-slate-800">
                <div className="text-slate-400">{k}</div>
                <div className="font-mono text-sm font-semibold text-emerald-300 mt-1">{v}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CompetitorsSection({
  report,
  onAddCompetitor,
  onRemoveCompetitor,
  loadingCompetitor,
}: {
  report: AnalysisReport;
  onAddCompetitor: (url: string) => Promise<void>;
  onRemoveCompetitor: (id: string) => void;
  loadingCompetitor: boolean;
}) {
  const [urlInput, setUrlInput] = useState('');
  const [err, setErr] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setErr('');
    try {
      await onAddCompetitor(urlInput.trim());
      setUrlInput('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to fetch competitor URL.');
    }
  };

  const allSites = [report, ...report.competitors];
  const chartData = allSites.map((s) => ({
    name: s.domain,
    Overall: s.scores.overall.score ?? 0,
    SEO: s.scores.seo.score ?? 0,
    Performance: s.scores.performance.score ?? 0,
    Security: s.scores.security.score ?? 0,
  }));

  const opportunities: string[] = [];
  if (report.competitors.length > 0) {
    const maxWords = Math.max(...report.competitors.map((c) => c.seo.wordCount));
    if (maxWords > report.seo.wordCount + 150) {
      opportunities.push(`Competitor content averages higher depth (up to ${maxWords} words vs your ${report.seo.wordCount}).`);
    }
    const maxSchema = Math.max(...report.competitors.map((c) => c.structuredData.length));
    if (maxSchema > report.structuredData.length) {
      opportunities.push(`At least one competitor uses more structured data items (${maxSchema} vs your ${report.structuredData.length}).`);
    }
    const maxSec = Math.max(...report.competitors.map((c) => c.scores.security.score ?? 0));
    if (maxSec > (report.scores.security.score ?? 0)) {
      opportunities.push(`A competitor scores higher on security headers (${maxSec} vs your ${report.scores.security.score ?? 'N/A'}).`);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Add competitor URL (e.g. https://example.org)"
          className="flex-1 min-w-[240px] px-3.5 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
        />
        <button
          type="submit"
          disabled={loadingCompetitor}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 cursor-pointer disabled:opacity-60"
        >
          <Plus className="w-3.5 h-3.5" />
          {loadingCompetitor ? 'Analyzing...' : 'Compare Competitor'}
        </button>
      </form>
      {err && <p className="text-xs text-rose-400">{err}</p>}

      {report.competitors.length === 0 ? (
        <div className="rounded-xl p-8 glass-panel text-center text-xs text-slate-400">
          Add one or more real competitor URLs above to compare titles, word counts, schema, mobile viewport, security headers, tech stack, internal links, and scores side by side.
        </div>
      ) : (
        <>
          {opportunities.length > 0 && (
            <div className="rounded-xl p-4 glass-panel space-y-1.5">
              <h3 className="text-xs font-semibold text-amber-300">Detected Improvement Opportunities</h3>
              <ul className="text-xs text-slate-300 list-disc list-inside space-y-1">
                {opportunities.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl p-5 glass-panel">
            <h3 className="text-sm font-semibold text-slate-100 mb-3">Side-by-Side Score Comparison</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0b1124', borderColor: '#334155', fontSize: '12px' }} />
                  <Bar dataKey="Overall" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="SEO" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Security" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl glass-panel overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="text-left py-2.5 px-4">Domain</th>
                  <th className="text-right py-2.5 px-2">Overall</th>
                  <th className="text-right py-2.5 px-2">SEO</th>
                  <th className="text-right py-2.5 px-2">Perf</th>
                  <th className="text-right py-2.5 px-2">Sec</th>
                  <th className="text-right py-2.5 px-2">Words</th>
                  <th className="text-right py-2.5 px-2">Title Chars</th>
                  <th className="text-right py-2.5 px-2">H1s</th>
                  <th className="text-right py-2.5 px-2">Schema</th>
                  <th className="text-right py-2.5 px-2">Tech</th>
                  <th className="text-right py-2.5 px-2">Int. Links</th>
                  <th className="text-right py-2.5 px-2">TTFB</th>
                  <th className="text-right py-2.5 px-4">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {allSites.map((s, idx) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-100 whitespace-nowrap">
                      {s.domain}
                      {idx === 0 && <span className="ml-1.5 text-[11px] text-cyan-300">(You)</span>}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-cyan-300">{s.scores.overall.score ?? '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.scores.seo.score ?? '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.scores.performance.score ?? '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.scores.security.score ?? '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.seo.wordCount}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.seo.titleLength}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.seo.h1s.length}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.structuredData.length}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.technologies.length}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.links.filter((l) => l.isInternal).length}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-200">{s.performance.timing.ttfbMs !== null ? `${s.performance.timing.ttfbMs}ms` : '—'}</td>
                    <td className="py-2.5 px-4 text-right">
                      {idx > 0 ? (
                        <button
                          type="button"
                          onClick={() => onRemoveCompetitor(s.id)}
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
