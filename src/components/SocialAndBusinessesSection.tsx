import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  PanelBottom,
  PanelTop,
  Phone,
  Play,
  Search,
  Share2,
  Square,
  X,
} from 'lucide-react';
import type { AnalysisReport, AppSettings, SocialBusinessReport, SocialLinkDetail } from '../engine/types';
import {
  runDeepDirectoryScan,
  type DeepDirectoryProgress,
  type ScanController,
} from '../engine/analyzer';
import {
  copyPromotedBusinessesForExcel,
  exportPromotedBusinessesCsv,
  exportSocialLinksCsv,
} from '../engine/exports';
import { CopyButton, safeHref } from './BrandMark';

const ROWS_PER_PAGE = 50;

function SocialLinksTable({
  title,
  subtitle,
  icon,
  links,
  emptyText,
  accentClass,
  allResultsText,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  links: SocialLinkDetail[];
  emptyText: string;
  accentClass: string;
  allResultsText?: string;
}) {
  return (
    <div className="rounded-xl glass-panel overflow-hidden">
      <div className="p-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-950/35">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${accentClass}`}>
            {icon}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              {title} <span className="font-mono text-xs text-slate-400">({links.length})</span>
            </h3>
            <p className="text-[11px] text-slate-400">{subtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {links.length > 0 && (
            <CopyButton
              text={links.map((l) => `${l.platform}\t${l.handle}\t${l.url}\t${l.phone || ''}`).join('\n')}
              label="Copy Section"
            />
          )}
          {allResultsText && (
            <CopyButton
              text={allResultsText}
              label="Copy All"
            />
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
              <th className="text-left py-2.5 px-3 w-10">#</th>
              <th className="text-left py-2.5 px-3">Platform</th>
              <th className="text-left py-2.5 px-3">Handle / Username</th>
              <th className="text-left py-2.5 px-3">Social Media URL</th>
              <th className="text-left py-2.5 px-3">Phone Number</th>
              <th className="text-left py-2.5 px-3">Label / Anchor</th>
              <th className="text-left py-2.5 px-3">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {links.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-500">
                  {emptyText}
                </td>
              </tr>
            ) : (
              links.map((s, idx) => (
                <tr key={`${s.zone || 'body'}-${s.platform}-${s.url}-${idx}`} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-100 whitespace-nowrap">{s.platform}</td>
                  <td className="py-2.5 px-3 font-mono text-cyan-300 whitespace-nowrap">{s.handle}</td>
                  <td className="py-2.5 px-3 max-w-[260px]">
                    <a
                      href={safeHref(s.url) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-300 hover:underline break-all"
                    >
                      <span className="truncate max-w-[220px]">{s.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </td>
                  <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                    {s.phone ? (
                      <span className="text-emerald-300">{s.phone}</span>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 max-w-[160px] truncate">{s.anchorText || '—'}</td>
                  <td className="py-2.5 px-3 text-slate-400 capitalize whitespace-nowrap">
                    {s.zone === 'meta' ? 'Meta' : s.zone === 'schema' ? 'Schema' : s.source}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SocialAndBusinessesSection({
  report,
  settings,
  onUpdateSocialBusinesses,
}: {
  report: AnalysisReport;
  settings?: AppSettings;
  onUpdateSocialBusinesses?: (updated: SocialBusinessReport) => void;
}) {
  const sb = report.socialAndBusinesses;
  const [subTab, setSubTab] = useState<'social' | 'businesses' | 'contacts'>('social');
  const [socialSearch, setSocialSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<'ALL' | 'header' | 'footer' | 'other'>('ALL');
  const [bizSearch, setBizSearch] = useState('');
  const [bizPage, setBizPage] = useState(1);
  const [copiedExcel, setCopiedExcel] = useState(false);

  // Deep Directory Scan state
  const [dirUrl, setDirUrl] = useState(() => sb?.directoryCandidateUrls?.[0] || report.finalUrl);
  const [maxDirPages, setMaxDirPages] = useState(25);
  const [deepScanning, setDeepScanning] = useState(false);
  const [deepProgress, setDeepProgress] = useState<DeepDirectoryProgress | null>(null);
  const [deepError, setDeepError] = useState<string | null>(null);
  const scanCtrlRef = useRef<ScanController | null>(null);

  const normalizedSocial = useMemo(() => {
    if (!sb) return { header: [], footer: [], other: [], all: [] };
    const q = socialSearch.trim().toLowerCase();
    const matches = (s: SocialLinkDetail) => {
      if (platformFilter !== 'ALL' && s.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        s.platform.toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q) ||
        s.handle.toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        s.anchorText.toLowerCase().includes(q)
      );
    };

    const rawAll = sb.socialLinks || [];
    const headerBase = sb.headerSocialLinks ?? rawAll.filter((s) => s.zone === 'header');
    const footerBase = sb.footerSocialLinks ?? rawAll.filter((s) => s.zone === 'footer');
    const otherBase = sb.bodySocialLinks ?? rawAll.filter((s) => s.zone !== 'header' && s.zone !== 'footer');

    return {
      header: headerBase.filter(matches),
      footer: footerBase.filter(matches),
      other: otherBase.filter(matches),
      all: rawAll.filter(matches),
      totalHeader: headerBase.length,
      totalFooter: footerBase.length,
      totalOther: otherBase.length,
    };
  }, [sb, socialSearch, platformFilter]);

  const filteredBusinesses = useMemo(() => {
    if (!sb) return [];
    const q = bizSearch.trim().toLowerCase();
    if (!q) return sb.promotedBusinesses;
    return sb.promotedBusinesses.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.websiteUrl || '').toLowerCase().includes(q) ||
        (b.profileUrl || '').toLowerCase().includes(q) ||
        (b.phone || '').toLowerCase().includes(q) ||
        (b.email || '').toLowerCase().includes(q) ||
        (b.address || '').toLowerCase().includes(q) ||
        (b.category || '').toLowerCase().includes(q) ||
        b.source.toLowerCase().includes(q)
    );
  }, [sb, bizSearch]);

  const totalBizPages = Math.max(1, Math.ceil(filteredBusinesses.length / ROWS_PER_PAGE));
  const safeBizPage = Math.min(bizPage, totalBizPages);
  const pagedBusinesses = useMemo(() => {
    const start = (safeBizPage - 1) * ROWS_PER_PAGE;
    return filteredBusinesses.slice(start, start + ROWS_PER_PAGE);
  }, [filteredBusinesses, safeBizPage]);

  if (!sb) {
    return (
      <div className="rounded-xl p-6 glass-panel text-xs text-slate-400">
        Re-run analysis for {report.domain} to extract all social media links, phone numbers, emails, addresses, and promoted businesses.
      </div>
    );
  }

  const handleCopyBizExcel = async () => {
    await copyPromotedBusinessesForExcel(report);
    setCopiedExcel(true);
    setTimeout(() => setCopiedExcel(false), 1800);
  };

  const handleStartDeepScan = async () => {
    if (!settings || !onUpdateSocialBusinesses || deepScanning) return;
    setDeepError(null);
    const ctrl: ScanController = { paused: false, cancelled: false };
    scanCtrlRef.current = ctrl;
    setDeepScanning(true);
    setDeepProgress({
      pagesScanned: 0,
      maxPages: maxDirPages,
      businessesFound: sb.promotedBusinesses.length,
      currentUrl: dirUrl.trim() || report.finalUrl,
      queueRemaining: 1,
    });

    try {
      const updated = await runDeepDirectoryScan({
        startUrl: dirUrl.trim() || report.finalUrl,
        maxPages: maxDirPages,
        settings,
        existing: sb,
        controller: ctrl,
        onUpdate: (merged, progress) => {
          onUpdateSocialBusinesses(merged);
          setDeepProgress(progress);
        },
      });
      onUpdateSocialBusinesses(updated);
    } catch (err) {
      setDeepError(err instanceof Error ? err.message : 'Deep directory scan failed.');
    } finally {
      setDeepScanning(false);
      scanCtrlRef.current = null;
    }
  };

  const handleStopDeepScan = () => {
    if (scanCtrlRef.current) {
      scanCtrlRef.current.cancelled = true;
    }
  };

  // Full separated copy payload containing ALL Header, Footer, Body/Cards/Schema social links + contact summary + promoted businesses
  const formatSocialBlock = (label: string, items: SocialLinkDetail[]) => {
    if (items.length === 0) return `=== ${label} (0) ===\nNone`;
    const rows = items.map((l) => `${l.platform}\t${l.handle}\t${l.url}\t${l.phone || ''}`);
    return `=== ${label} (${items.length}) ===\nPlatform\tHandle\tURL\tPhone\n${rows.join('\n')}`;
  };

  const allSocialResultsText = [
    formatSocialBlock('HEADER SOCIAL MEDIA LINKS', normalizedSocial.header),
    formatSocialBlock('FOOTER SOCIAL MEDIA LINKS', normalizedSocial.footer),
    formatSocialBlock('PAGE BODY, BUSINESS CARDS & SCHEMA SOCIAL LINKS', normalizedSocial.other),
    sb.phones.length > 0 ? `=== PHONE NUMBERS (${sb.phones.length}) ===\n${sb.phones.join('\n')}` : '',
    sb.emails.length > 0 ? `=== EMAIL ADDRESSES (${sb.emails.length}) ===\n${sb.emails.join('\n')}` : '',
    sb.addresses.length > 0 ? `=== ADDRESSES (${sb.addresses.length}) ===\n${sb.addresses.join('\n')}` : '',
    sb.promotedBusinesses.length > 0
      ? `=== PROMOTED BUSINESSES (${sb.promotedBusinesses.length}) ===\nBusiness Name\tWebsite URL\tPhone\tEmail\tAddress\tSocial Links\n${sb.promotedBusinesses
          .map(
            (b) =>
              `${b.name}\t${b.websiteUrl || b.profileUrl || ''}\t${b.phone || ''}\t${b.email || ''}\t${b.address || ''}\t${b.socialLinks
                .map((sl) => sl.url)
                .join(' | ')}`
          )
          .join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return (
    <div className="space-y-5">
      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>Total Social</span>
          </div>
          <div className="font-mono text-2xl font-bold text-cyan-300 tabular-nums">{sb.socialLinks.length}</div>
          <div className="text-[10px] text-slate-500">{sb.platformsSummary.length} platform(s)</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <PanelTop className="w-3.5 h-3.5 text-sky-400" />
            <span>Header</span>
          </div>
          <div className="font-mono text-2xl font-bold text-sky-300 tabular-nums">{normalizedSocial.totalHeader ?? 0}</div>
          <div className="text-[10px] text-slate-500">Top / Nav links</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <PanelBottom className="w-3.5 h-3.5 text-fuchsia-400" />
            <span>Footer</span>
          </div>
          <div className="font-mono text-2xl font-bold text-fuchsia-300 tabular-nums">{normalizedSocial.totalFooter ?? 0}</div>
          <div className="text-[10px] text-slate-500">Bottom links</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-violet-400" />
            <span>Businesses</span>
          </div>
          <div className="font-mono text-2xl font-bold text-violet-300 tabular-nums">{sb.promotedBusinesses.length}</div>
          <div className="text-[10px] text-slate-500">Listed rows</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-emerald-400" />
            <span>Phones</span>
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">{sb.phones.length}</div>
          <div className="text-[10px] text-slate-500">Numbers found</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
            <span>WhatsApp</span>
          </div>
          <div className="font-mono text-2xl font-bold text-slate-100 tabular-nums">{sb.whatsappNumbers.length}</div>
          <div className="text-[10px] text-slate-500">Direct links</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-amber-300" />
            <span>Emails</span>
          </div>
          <div className="font-mono text-2xl font-bold text-amber-200 tabular-nums">{sb.emails.length}</div>
          <div className="text-[10px] text-slate-500">Public emails</div>
        </div>
        <div className="rounded-xl p-3.5 glass-panel space-y-1">
          <div className="text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-rose-300" />
            <span>Pages</span>
          </div>
          <div className="font-mono text-2xl font-bold text-slate-100 tabular-nums">{sb.pagesScannedForContacts}</div>
          <div className="text-[10px] text-slate-500">{sb.addresses.length} address(es)</div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/70 border border-slate-800/80">
          {(
            [
              ['social', `Social Media Links (${sb.socialLinks.length})`],
              ['businesses', `Promoted Businesses (${sb.promotedBusinesses.length})`],
              ['contacts', 'Phone, Email & Addresses'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                subTab === id ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'social' && (
            <>
              <CopyButton text={allSocialResultsText} label="Copy All Results" />
              <button
                type="button"
                onClick={() => exportSocialLinksCsv(report)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Social CSV
              </button>
            </>
          )}
          {subTab === 'businesses' && (
            <>
              <button
                type="button"
                onClick={handleCopyBizExcel}
                disabled={sb.promotedBusinesses.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-cyan-400/50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {copiedExcel ? 'Copied!' : 'Copy for Excel'}
              </button>
              <button
                type="button"
                onClick={() => exportPromotedBusinessesCsv(report)}
                disabled={sb.promotedBusinesses.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-cyan-400/50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Businesses CSV
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: Social Media Links — Header, Footer, and Body/Cards/Schema separated cleanly */}
      {subTab === 'social' && (
        <div className="space-y-4">
          <div className="rounded-xl p-3.5 glass-panel flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ['ALL', `All Zones (${sb.socialLinks.length})`],
                  ['header', `Header (${normalizedSocial.totalHeader ?? 0})`],
                  ['footer', `Footer (${normalizedSocial.totalFooter ?? 0})`],
                  ['other', `Body / Cards / Schema (${normalizedSocial.totalOther ?? 0})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setZoneFilter(id)}
                  className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                    zoneFilter === id
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={socialSearch}
                onChange={(e) => setSocialSearch(e.target.value)}
                placeholder="Search platform, handle, phone..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
              />
            </div>
          </div>

          {sb.platformsSummary.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setPlatformFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                  platformFilter === 'ALL'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                All Platforms ({sb.socialLinks.length})
              </button>
              {sb.platformsSummary.map((p) => (
                <button
                  key={p.platform}
                  type="button"
                  onClick={() => setPlatformFilter(p.platform)}
                  className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                    platformFilter === p.platform
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.platform} ({p.count})
                </button>
              ))}
            </div>
          )}

          {/* SEPARATE SECTION 1: HEADER SOCIAL MEDIA LINKS */}
          {(zoneFilter === 'ALL' || zoneFilter === 'header') && (
            <SocialLinksTable
              title="Header Social Media Links"
              subtitle="Strictly separated links found inside the site <header>, top bar, or main navigation area."
              icon={<PanelTop className="w-4 h-4 text-sky-300" />}
              links={normalizedSocial.header}
              emptyText="No social media links detected in the header."
              accentClass="bg-sky-500/15 border-sky-500/35"
              allResultsText={allSocialResultsText}
            />
          )}

          {/* SEPARATE SECTION 2: FOOTER SOCIAL MEDIA LINKS */}
          {(zoneFilter === 'ALL' || zoneFilter === 'footer') && (
            <SocialLinksTable
              title="Footer Social Media Links"
              subtitle="Strictly separated links found inside the site <footer> or bottom bar area."
              icon={<PanelBottom className="w-4 h-4 text-fuchsia-300" />}
              links={normalizedSocial.footer}
              emptyText="No social media links detected in the footer."
              accentClass="bg-fuchsia-500/15 border-fuchsia-500/35"
              allResultsText={allSocialResultsText}
            />
          )}

          {/* SEPARATE SECTION 3: BODY / BUSINESS CARDS / META / SCHEMA SOCIAL LINKS */}
          {(zoneFilter === 'ALL' || zoneFilter === 'other') && (
            <SocialLinksTable
              title="Page Body, Business Cards &amp; Schema Social Links"
              subtitle="Links found inside main page content, directory cards, meta tags, or JSON-LD structured data."
              icon={<Layers className="w-4 h-4 text-cyan-300" />}
              links={normalizedSocial.other}
              emptyText="No additional social media links detected outside the header and footer."
              accentClass="bg-cyan-500/15 border-cyan-500/35"
              allResultsText={allSocialResultsText}
            />
          )}
        </div>
      )}

      {/* TAB 2: Promoted Businesses — Deep Directory Scan + Paginated Row-by-Row Table */}
      {subTab === 'businesses' && (
        <div className="space-y-4">
          {sb.spaWarning && (
            <div className="rounded-xl p-4 border border-amber-500/40 bg-amber-500/10 flex items-start gap-3 text-xs text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">Dynamic JavaScript (SPA) Notice</div>
                <p className="text-amber-200/90 leading-relaxed">{sb.spaWarning}</p>
              </div>
            </div>
          )}

          {/* Deep Directory / Multi-Page Scan Panel */}
          {settings && onUpdateSocialBusinesses && (
            <div className="rounded-xl p-4 glass-panel space-y-3 border border-violet-500/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-violet-300" />
                    <span>Deep Directory / Multi-Page Scan</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    For large directories with thousands of listings split across pages, enter the directory/category URL and crawl pagination automatically.
                  </p>
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  {(sb.paginationUrls?.length || 0)} pagination &bull; {(sb.directoryCandidateUrls?.length || 0)} directory link(s) detected
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-400">Directory URL</span>
                  <button
                    type="button"
                    disabled={deepScanning || !dirUrl}
                    onClick={() => {
                      setDirUrl('');
                      setDeepError(null);
                    }}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Clear directory URL"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="url"
                    value={dirUrl}
                    onChange={(e) => setDirUrl(e.target.value)}
                    placeholder="https://example.com/directory"
                    disabled={deepScanning}
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-950/80 border border-slate-700 text-xs text-slate-100 font-mono"
                  />
                  <select
                    value={maxDirPages}
                    onChange={(e) => setMaxDirPages(Number(e.target.value))}
                    disabled={deepScanning}
                    aria-label="Maximum directory pages to scan"
                    className="h-9 px-3 rounded-lg bg-slate-950/80 border border-slate-700 text-xs text-slate-100 shrink-0"
                  >
                    <option value={10}>Up to 10 pages</option>
                    <option value={25}>Up to 25 pages</option>
                    <option value={50}>Up to 50 pages</option>
                    <option value={100}>Up to 100 pages</option>
                  </select>
                  {deepScanning ? (
                    <button
                      type="button"
                      onClick={handleStopDeepScan}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold hover:bg-rose-500/30 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Stop Scan
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartDeepScan}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Scan Directory
                    </button>
                  )}
                </div>
              </div>

              {sb.directoryCandidateUrls && sb.directoryCandidateUrls.length > 0 && !deepScanning && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500">Detected listing URLs:</span>
                  {sb.directoryCandidateUrls.slice(0, 5).map((u) => {
                    let short = u;
                    try {
                      short = new URL(u).pathname || u;
                    } catch {
                      short = u;
                    }
                    return (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setDirUrl(u)}
                        className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-400/60 font-mono cursor-pointer max-w-[200px] truncate"
                        title={u}
                      >
                        {short}
                      </button>
                    );
                  })}
                </div>
              )}

              {deepScanning && deepProgress && (
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                      Scanning page {deepProgress.pagesScanned} of {deepProgress.maxPages} &bull;{' '}
                      <strong className="text-violet-300">{deepProgress.businessesFound}</strong> businesses found
                    </span>
                    <span className="font-mono text-slate-400">Queue: {deepProgress.queueRemaining}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(4, Math.round((deepProgress.pagesScanned / deepProgress.maxPages) * 100)))}%`,
                      }}
                    />
                  </div>
                  <div className="font-mono text-[10px] text-slate-500 truncate">{deepProgress.currentUrl}</div>
                </div>
              )}

              {deepError && <div className="text-xs text-rose-300">{deepError}</div>}
            </div>
          )}

          {/* Spreadsheet Directory Table */}
          <div className="rounded-xl glass-panel overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Promoted / Listed Businesses Directory ({filteredBusinesses.length})
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Every separately promoted business, partner, sponsor, or directory listing detected on the website, arranged line by line and column by column.
                </p>
              </div>
              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bizSearch}
                  onChange={(e) => {
                    setBizSearch(e.target.value);
                    setBizPage(1);
                  }}
                  placeholder="Search business, phone, mail..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-700/80 text-slate-300 bg-slate-950/70">
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 w-10">#</th>
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 min-w-[170px]">Business Name</th>
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 min-w-[190px]">Website URL</th>
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 min-w-[140px]">Phone Number</th>
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 min-w-[180px]">Email (Mail)</th>
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 min-w-[200px]">Address</th>
                    <th className="text-left py-3 px-3 border-r border-slate-800/70 min-w-[140px]">Social Links</th>
                    <th className="text-left py-3 px-3">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {pagedBusinesses.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 px-4 text-center text-slate-400 space-y-1">
                        <p>No separately promoted third-party business listings with contact details were detected yet.</p>
                        <p className="text-[11px] text-slate-500">
                          Try running the <strong>Deep Directory Scan</strong> above on the directory/listing URL if entries are split across inner pages or pagination.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    pagedBusinesses.map((biz, idx) => {
                      const rowNum = (safeBizPage - 1) * ROWS_PER_PAGE + idx + 1;
                      return (
                        <tr key={biz.id} className="hover:bg-slate-800/35 align-top">
                          <td className="py-3 px-3 border-r border-slate-800/50 font-mono text-slate-500 tabular-nums">
                            {rowNum}
                          </td>
                          <td className="py-3 px-3 border-r border-slate-800/50">
                            <div className="font-semibold text-slate-100">{biz.name}</div>
                            {biz.category && (
                              <div className="text-[10px] text-slate-500 mt-0.5">{biz.category}</div>
                            )}
                            {biz.profileUrl && !biz.websiteUrl && (
                              <a
                                href={safeHref(biz.profileUrl) || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] text-violet-300 hover:underline mt-0.5"
                              >
                                <span>Directory Profile</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </td>
                          <td className="py-3 px-3 border-r border-slate-800/50">
                            {biz.websiteUrl ? (
                              <a
                                href={safeHref(biz.websiteUrl) || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-300 hover:underline break-all"
                              >
                                <span>{biz.websiteUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 border-r border-slate-800/50 font-mono whitespace-nowrap">
                            {biz.phone ? (
                              <span className="text-emerald-300">{biz.phone}</span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 border-r border-slate-800/50 font-mono break-all">
                            {biz.email ? (
                              <span className="text-amber-200">{biz.email}</span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 border-r border-slate-800/50 text-slate-300">
                            {biz.address || <span className="text-slate-600">—</span>}
                          </td>
                          <td className="py-3 px-3 border-r border-slate-800/50">
                            {biz.socialLinks.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {biz.socialLinks.map((sl, si) => (
                                  <a
                                    key={si}
                                    href={safeHref(sl.url) || undefined}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] text-sky-300 hover:underline whitespace-nowrap"
                                  >
                                    {sl.platform}
                                  </a>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-400 whitespace-nowrap">{biz.source}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalBizPages > 1 && (
              <div className="p-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 bg-slate-950/40">
                <span>
                  Showing {(safeBizPage - 1) * ROWS_PER_PAGE + 1}–{Math.min(safeBizPage * ROWS_PER_PAGE, filteredBusinesses.length)} of{' '}
                  {filteredBusinesses.length} businesses
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeBizPage <= 1}
                    onClick={() => setBizPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 disabled:opacity-40 cursor-pointer hover:border-cyan-400/50"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <span className="font-mono text-slate-200">
                    Page {safeBizPage} / {totalBizPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeBizPage >= totalBizPages}
                    onClick={() => setBizPage((p) => Math.min(totalBizPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 disabled:opacity-40 cursor-pointer hover:border-cyan-400/50"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Site-Wide Contacts Summary */}
      {subTab === 'contacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Phones */}
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Phone className="w-4 h-4 text-emerald-400" />
                <span>Phone Numbers ({sb.phones.length})</span>
              </h3>
              {sb.phones.length > 0 && <CopyButton text={sb.phones.join('\n')} label="Copy All" />}
            </div>
            {sb.phones.length === 0 ? (
              <p className="text-slate-500">No phone numbers detected.</p>
            ) : (
              <div className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
                {sb.phones.map((ph, i) => (
                  <div key={i} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-emerald-300">{ph}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(ph)}
                      className="text-slate-400 hover:text-cyan-300 cursor-pointer"
                      title="Copy number"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Emails */}
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Mail className="w-4 h-4 text-amber-300" />
                <span>Email Addresses ({sb.emails.length})</span>
              </h3>
              {sb.emails.length > 0 && <CopyButton text={sb.emails.join('\n')} label="Copy All" />}
            </div>
            {sb.emails.length === 0 ? (
              <p className="text-slate-500">No public email addresses detected.</p>
            ) : (
              <div className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
                {sb.emails.map((em, i) => (
                  <div key={i} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-amber-200 break-all">{em}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(em)}
                      className="text-slate-400 hover:text-cyan-300 cursor-pointer shrink-0"
                      title="Copy email"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* WhatsApp */}
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp Numbers ({sb.whatsappNumbers.length})</span>
              </h3>
              {sb.whatsappNumbers.length > 0 && <CopyButton text={sb.whatsappNumbers.join('\n')} label="Copy All" />}
            </div>
            {sb.whatsappNumbers.length === 0 ? (
              <p className="text-slate-500">No direct WhatsApp links detected.</p>
            ) : (
              <div className="space-y-1.5 font-mono text-emerald-300">
                {sb.whatsappNumbers.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}
          </div>

          {/* Physical Addresses */}
          <div className="rounded-xl p-5 glass-panel space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rose-300" />
                <span>Physical Addresses ({sb.addresses.length})</span>
              </h3>
              {sb.addresses.length > 0 && <CopyButton text={sb.addresses.join('\n')} label="Copy All" />}
            </div>
            {sb.addresses.length === 0 ? (
              <p className="text-slate-500">No structured or &lt;address&gt; tags detected.</p>
            ) : (
              <div className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto space-y-1.5">
                {sb.addresses.map((addr, i) => (
                  <p key={i} className="pt-1.5 text-slate-300 leading-relaxed">{addr}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transparency note */}
      <div className="rounded-xl p-4 glass-panel text-[11px] text-slate-400 space-y-1">
        {sb.notes.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </div>
    </div>
  );
}
