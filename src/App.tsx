import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bookmark,
  Building2,
  CheckCircle2,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Gauge,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  Link2Off,
  Loader2,
  Menu,
  Pause,
  Play,
  Radar,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { runWebsiteAnalysis, type ScanController } from './engine/analyzer';
import {
  copyReportForExcel,
  exportReportCsv,
  exportReportJson,
  exportReportPdf,
} from './engine/exports';
import {
  clearAllWorkspaceReports,
  DEFAULT_SETTINGS,
  deleteWorkspaceReport,
  loadSettings,
  loadWorkspaceReports,
  saveReportToWorkspace,
  saveSettings,
} from './engine/storage';
import { getRuntimeMode } from './engine/transport';
import type { AnalysisReport, AppSettings, CategoryScore, ScanProgress } from './engine/types';
import { BrandIcon, OWNER_LINKEDIN_URL } from './components/BrandMark';
import { ScoreCardsGrid } from './components/ScoreCards';
import {
  AccessibilityImagesSection,
  BrokenLinksSection,
  CompetitorsSection,
  HostingDnsSslSection,
  OptimizationCenterSection,
  SecurityHeadersSection,
  SpeedMobileSection,
  StructuredDataSection,
  TechStackSection,
} from './components/ReportSections';
import { OffPageSeoDeepSection, OnPageSeoDeepSection } from './components/OnOffPageSeoSections';
import { KeywordsAiSearchSection } from './components/KeywordsAiSearchSection';
import { SocialAndBusinessesSection } from './components/SocialAndBusinessesSection';
import { SettingsView, WorkspaceView } from './components/WorkspaceAndSettings';

type NavId =
  | 'overview'
  | 'seo'
  | 'traffic'
  | 'keywords'
  | 'social-businesses'
  | 'hosting'
  | 'speed'
  | 'security'
  | 'links'
  | 'tech'
  | 'schema'
  | 'accessibility'
  | 'competitors'
  | 'actions'
  | 'workspace'
  | 'settings';

export default function App() {
  const runtimeMode = getRuntimeMode();
  const isExtension = runtimeMode === 'chrome-extension';

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [urlInput, setUrlInput] = useState('');
  const [scanMode, setScanMode] = useState<'single' | 'crawl'>(() => loadSettings().defaultScanMode);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<NavId>('overview');

  const [isScanning, setIsScanning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [savedReports, setSavedReports] = useState<AnalysisReport[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [loadingCompetitor, setLoadingCompetitor] = useState(false);
  const [hasDownloadedZip, setHasDownloadedZip] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const controllerRef = useRef<ScanController>({ paused: false, cancelled: false });

  useEffect(() => {
    loadWorkspaceReports().then(setSavedReports);
    // Support ?inspect= URL query param when opened from Chrome Extension icon click
    const params = new URLSearchParams(window.location.search);
    const inspectUrl = params.get('inspect');
    if (inspectUrl && /^https?:\/\//i.test(inspectUrl)) {
      setUrlInput(inspectUrl);
    }
  }, []);

  const showToast = (msg: string) => {
    if (!settings.notificationsEnabled) return;
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleDownloadExtensionZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    try {
      const endpoints = ['/api/download-extension', '/website-analyser-pro-extension.zip'];
      let validBlob: Blob | null = null;

      for (const endpoint of endpoints) {
        try {
          const res = await fetch(endpoint, { cache: 'no-store' });
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          const bytes = new Uint8Array(buf);
          // Verify real ZIP archive magic bytes (PK\x03\x04) and non-stub size (>100 KB)
          const isValidZip =
            bytes.byteLength > 100_000 &&
            bytes[0] === 0x50 &&
            bytes[1] === 0x4b &&
            bytes[2] === 0x03 &&
            bytes[3] === 0x04;
          if (isValidZip) {
            validBlob = new Blob([bytes], { type: 'application/zip' });
            break;
          }
        } catch {
          // try fallback endpoint
        }
      }

      if (!validBlob) {
        setScanError('Extension ZIP package could not be verified. Please try again in a moment.');
        return;
      }

      const blobUrl = URL.createObjectURL(validBlob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'website-analyser-pro-extension.zip';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15_000);

      const kbSize = Math.round(validBlob.size / 1024);
      setHasDownloadedZip(true);
      showToast(`Downloaded Extension ZIP (${kbSize} KB)`);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleAnalyze = async (e?: React.FormEvent, overrideUrl?: string) => {
    e?.preventDefault();
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setScanError('Enter a website URL (e.g. https://example.com) to start analysis.');
      return;
    }

    // Cancel any previous in-flight scan so an older response can never overwrite the new report
    controllerRef.current.cancelled = true;
    const runController: ScanController = { paused: false, cancelled: false };
    controllerRef.current = runController;

    setScanError(null);
    setIsScanning(true);
    setIsPaused(false);
    setProgress({
      phase: 'Starting analysis',
      pagesDone: 0,
      pagesTotal: 1,
      requestsCompleted: 0,
      errorsCount: 0,
      bytesTransferred: 0,
      currentUrl: target,
      paused: false,
      cancelled: false,
      percent: 4,
    });

    try {
      const result = await runWebsiteAnalysis({
        url: target,
        scanMode,
        settings,
        controller: runController,
        onProgress: (p) => {
          if (controllerRef.current === runController) setProgress(p);
        },
      });
      if (controllerRef.current !== runController || runController.cancelled) return;
      setReport(result);
      setActiveNav('overview');
      showToast(`Analysis complete for ${result.domain}`);
    } catch (err) {
      if (controllerRef.current !== runController || runController.cancelled) return;
      setScanError(err instanceof Error ? err.message : 'Unable to analyze website.');
    } finally {
      if (controllerRef.current === runController) {
        setIsScanning(false);
        setIsPaused(false);
      }
    }
  };

  const handleTogglePause = () => {
    const next = !controllerRef.current.paused;
    controllerRef.current.paused = next;
    setIsPaused(next);
  };

  const handleCancelScan = () => {
    controllerRef.current.cancelled = true;
    controllerRef.current.paused = false;
    setIsPaused(false);
  };

  const handleSaveToWorkspace = async () => {
    if (!report) return;
    await saveReportToWorkspace(report, settings.dataRetentionLimit);
    const updated = await loadWorkspaceReports();
    setSavedReports(updated);
    showToast(`Saved ${report.domain} to Workspace`);
  };

  const handleToggleActionFixed = (actionId: string) => {
    if (!report) return;
    setReport({
      ...report,
      actions: report.actions.map((a) => (a.id === actionId ? { ...a, fixed: !a.fixed } : a)),
    });
  };

  const handleAddCompetitor = async (compUrl: string) => {
    if (!report) return;
    setLoadingCompetitor(true);
    try {
      const compResult = await runWebsiteAnalysis({
        url: compUrl,
        scanMode: 'single',
        settings: { ...settings, enabledModules: { ...settings.enabledModules, brokenLinks: false, rdap: false } },
        controller: { paused: false, cancelled: false },
        onProgress: () => undefined,
      });
      setReport({ ...report, competitors: [...report.competitors, compResult] });
      showToast(`Added competitor ${compResult.domain}`);
    } finally {
      setLoadingCompetitor(false);
    }
  };

  const handleRemoveCompetitor = (compId: string) => {
    if (!report) return;
    setReport({ ...report, competitors: report.competitors.filter((c) => c.id !== compId) });
  };

  const handleExcelCopy = async () => {
    if (!report) return;
    await copyReportForExcel(report, settings.exportColumns);
    showToast('Copied tabular report for Excel');
  };

  const handleSelectScoreCategory = (id: CategoryScore['id']) => {
    if (id === 'seo' || id === 'technical' || id === 'content') setActiveNav('seo');
    else if (id === 'performance' || id === 'mobile') setActiveNav('speed');
    else if (id === 'security') setActiveNav('security');
    else setActiveNav('overview');
  };

  const canvasClass =
    settings.themeVariant === 'nebula'
      ? 'cosmic-canvas-nebula'
      : settings.themeVariant === 'emerald'
        ? 'cosmic-canvas-emerald'
        : 'cosmic-canvas';

  const brokenCount = report ? report.links.filter((l) => l.verdict === 'broken').length : 0;
  const openActionsCount = report ? report.actions.filter((a) => a.priority !== 'passed' && !a.fixed).length : 0;

  const navItems: Array<{ id: NavId; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'seo', label: 'On-Page SEO', icon: Search },
    { id: 'traffic', label: 'Off-Page SEO', icon: TrendingUp },
    { id: 'keywords', label: 'Keywords & AI Search', icon: Sparkles, count: report?.keywordIntelligence?.totalKeywordsAnalyzed },
    {
      id: 'social-businesses',
      label: 'Social & Businesses',
      icon: Building2,
      count: report?.socialAndBusinesses
        ? report.socialAndBusinesses.socialLinks.length + report.socialAndBusinesses.promotedBusinesses.length
        : undefined,
    },
    { id: 'hosting', label: 'Hosting, DNS & SSL', icon: Globe },
    { id: 'speed', label: 'Speed & Mobile', icon: Gauge },
    { id: 'security', label: 'Security Headers', icon: ShieldCheck },
    { id: 'links', label: 'Broken Links', icon: Link2Off, count: report ? brokenCount : undefined },
    { id: 'tech', label: 'Tech Stack', icon: Cpu, count: report ? report.technologies.length : undefined },
    { id: 'schema', label: 'Structured Data', icon: Code2, count: report ? report.structuredData.length : undefined },
    { id: 'accessibility', label: 'Accessibility & Images', icon: ImageIcon },
    { id: 'competitors', label: 'Competitors', icon: Users, count: report ? report.competitors.length : undefined },
    { id: 'actions', label: 'Action Center', icon: Sparkles, count: report ? openActionsCount : undefined },
    { id: 'workspace', label: 'Workspace', icon: FolderOpen, count: savedReports.length || undefined },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const reportNavButtons: Array<{ id: NavId; label: string }> = [
    { id: 'seo', label: 'On-Page SEO' },
    { id: 'traffic', label: 'Off-Page SEO' },
    { id: 'keywords', label: `Keywords & AI (${report?.keywordIntelligence?.totalKeywordsAnalyzed ?? 0})` },
    {
      id: 'social-businesses',
      label: `Social & Businesses (${
        report?.socialAndBusinesses
          ? report.socialAndBusinesses.socialLinks.length + report.socialAndBusinesses.promotedBusinesses.length
          : 0
      })`,
    },
    { id: 'hosting', label: 'Hosting, DNS & SSL' },
    { id: 'speed', label: 'Speed & Mobile' },
    { id: 'security', label: 'Security Headers' },
    { id: 'links', label: `Broken Links (${brokenCount})` },
    { id: 'tech', label: `Tech Stack (${report?.technologies.length ?? 0})` },
    { id: 'competitors', label: `Competitors (${report?.competitors.length ?? 0})` },
    { id: 'actions', label: `Actions (${openActionsCount})` },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 h-16 border-b border-slate-800/80 shrink-0">
        <BrandIcon size={32} className="shrink-0" />
        <div className="min-w-0">
          <div className="font-display text-sm font-bold text-slate-100 truncate">Website Analyser Pro</div>
          <div className="text-[11px] text-slate-400 truncate">
            {isExtension ? 'Chrome Extension' : 'SEO Intelligence'}
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-cyan-500/20 to-violet-500/15 text-cyan-200 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">{item.count}</span>
              )}
            </button>
          );
        })}
      </nav>

      {!isExtension && !hasDownloadedZip && (
        <div className="p-3 border-t border-slate-800/80 shrink-0">
          <button
            type="button"
            disabled={downloadingZip}
            onClick={handleDownloadExtensionZip}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-950 bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            {downloadingZip ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {downloadingZip ? 'Preparing ZIP...' : 'Download Extension ZIP'}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className={`min-h-screen flex ${canvasClass} text-slate-100`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-slate-800/80 bg-[#070b1a]/90 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] h-full bg-[#070b1a] border-r border-slate-800 z-10">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-3 p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (3 clean zones) */}
        <header className="sticky top-0 z-30 h-16 px-4 md:px-6 flex items-center justify-between gap-4 border-b border-slate-800/80 bg-[#070b1a]/85 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-100 truncate whitespace-nowrap">
              {navItems.find((n) => n.id === activeNav)?.label}
            </div>
          </div>

          <div className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-400">
            <button type="button" onClick={() => setActiveNav('overview')} className="hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer">
              Overview
            </button>
            <button type="button" onClick={() => setActiveNav('actions')} className="hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer">
              Optimization
            </button>
            <button type="button" onClick={() => setActiveNav('workspace')} className="hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer">
              Workspace
            </button>
            <button type="button" onClick={() => setActiveNav('settings')} className="hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer">
              Settings
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {report && (
              <button
                type="button"
                onClick={() => {
                  setReport(null);
                  setActiveNav('overview');
                  setScanError(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 border border-slate-700/80 bg-slate-900/70 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Scan
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 md:px-6 py-6 space-y-6">
          {/* Compact URL Toolbar shown only when a report is open */}
          {report && activeNav !== 'workspace' && activeNav !== 'settings' && (
          <section className="rounded-2xl p-4 sm:p-5 glass-panel space-y-3">
            <form onSubmit={handleAnalyze} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Website URL</span>
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput('');
                    setScanError(null);
                  }}
                  disabled={!urlInput && !scanError}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Clear URL"
                >
                  <X className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Radar className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Enter website URL (e.g. https://example.com)"
                    className="w-full h-10 pl-10 pr-4 rounded-xl bg-slate-950/80 border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
                  />
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  <div className="inline-flex items-center h-10 p-1 rounded-xl bg-slate-900/80 border border-slate-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => setScanMode('single')}
                      className={`h-full px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        scanMode === 'single' ? 'bg-slate-800 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Single URL
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanMode('crawl')}
                      className={`h-full px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        scanMode === 'crawl' ? 'bg-slate-800 text-violet-200' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Full Crawl
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className={`inline-flex items-center justify-center h-10 w-10 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                      showAdvanced
                        ? 'border-cyan-400/50 bg-cyan-500/10 text-cyan-200'
                        : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:text-slate-100'
                    }`}
                    title="Advanced Settings"
                    aria-label="Advanced Settings"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>

                  <button
                    type="submit"
                    disabled={isScanning}
                    className="h-10 px-5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 flex-1 sm:flex-initial"
                  >
                    {isScanning ? 'Analyzing...' : 'Analyze Website'}
                  </button>
                </div>
              </div>
            </form>

            {showAdvanced && (
              <div className="pt-4 border-t border-slate-800/80 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Primary Keyword</span>
                  <input
                    type="text"
                    value={settings.crawl.primaryKeyword}
                    onChange={(e) =>
                      handleUpdateSettings({
                        ...settings,
                        crawl: { ...settings.crawl, primaryKeyword: e.target.value },
                      })
                    }
                    placeholder="e.g. technical seo"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Secondary Keywords</span>
                  <input
                    type="text"
                    value={settings.crawl.secondaryKeywords}
                    onChange={(e) =>
                      handleUpdateSettings({
                        ...settings,
                        crawl: { ...settings.crawl, secondaryKeywords: e.target.value },
                      })
                    }
                    placeholder="comma, separated"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Max Crawl Pages</span>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={settings.crawl.maxPages}
                    onChange={(e) =>
                      handleUpdateSettings({
                        ...settings,
                        crawl: { ...settings.crawl, maxPages: Number(e.target.value) || 12 },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100 font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Max Depth</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={settings.crawl.maxDepth}
                    onChange={(e) =>
                      handleUpdateSettings({
                        ...settings,
                        crawl: { ...settings.crawl, maxDepth: Number(e.target.value) || 2 },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100 font-mono tabular-nums"
                  />
                </label>
              </div>
            )}

            {/* Scan Progress */}
            {isScanning && progress && (
              <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-cyan-300 font-medium">
                    <Activity className="w-3.5 h-3.5" />
                    <span>{progress.paused ? 'Paused' : progress.phase}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-400 tabular-nums font-mono">
                    <span>{progress.requestsCompleted} reqs</span>
                    <span>{progress.pagesDone}/{progress.pagesTotal} pages</span>
                    <span>{(progress.bytesTransferred / 1024).toFixed(1)} KB</span>
                    <span>{progress.percent}%</span>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-300"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-slate-500 truncate max-w-lg">{progress.currentUrl}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTogglePause}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-700 text-slate-200 hover:border-cyan-400/50 cursor-pointer"
                    >
                      {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                      {isPaused ? 'Resume' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelScan}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {scanError && (
              <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{scanError}</span>
              </div>
            )}
          </section>
          )}

          {/* Views that don't require an active report */}
          {activeNav === 'workspace' ? (
            <WorkspaceView
              reports={savedReports}
              activeId={report?.id ?? null}
              onLoad={(r) => {
                setReport(r);
                setUrlInput(r.targetUrl);
                setActiveNav('overview');
              }}
              onDelete={async (id) => {
                await deleteWorkspaceReport(id);
                setSavedReports(await loadWorkspaceReports());
              }}
              onRename={async (id, name) => {
                const target = savedReports.find((r) => r.id === id);
                if (!target) return;
                const updated = { ...target, name };
                await saveReportToWorkspace(updated);
                setSavedReports(await loadWorkspaceReports());
                if (report?.id === id) setReport(updated);
              }}
              onClearAll={async () => {
                await clearAllWorkspaceReports();
                setSavedReports([]);
                showToast('Cleared Workspace reports');
              }}
            />
          ) : activeNav === 'settings' ? (
            <SettingsView
              settings={settings}
              onChange={(next) => {
                handleUpdateSettings(next);
                showToast('Settings saved');
              }}
              onReset={() => {
                handleUpdateSettings(DEFAULT_SETTINGS);
                showToast('Settings reset to defaults');
              }}
              isExtension={isExtension}
            />
          ) : !report ? (
            /* URL-First Landing Page */
            <section className="min-h-[calc(100vh-11rem)] flex flex-col justify-center py-8 md:py-12">
              <div className="w-full max-w-4xl mx-auto space-y-8">
                <div className="text-center space-y-4">
                  <div className="flex justify-center">
                    <BrandIcon size={64} />
                  </div>
                  <h1 className="font-display text-3xl md:text-5xl font-bold text-slate-100 text-balance tracking-tight">
                    Website Analyser Pro
                  </h1>
                  <p className="text-sm md:text-base text-slate-400 max-w-2xl mx-auto leading-relaxed">
                    Enter any website URL below to run a real SEO, performance, security, DNS, SSL, structured data, and technical audit.
                  </p>
                </div>

                {/* Large Focal URL Input Box */}
                <div className="rounded-3xl p-5 sm:p-6 md:p-8 glass-panel border border-cyan-500/25 shadow-[0_0_60px_rgba(34,211,238,0.08)] space-y-5">
                  <form onSubmit={handleAnalyze} className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-xs font-medium text-slate-400">Website URL</span>
                        <button
                          type="button"
                          onClick={() => {
                            setUrlInput('');
                            setScanError(null);
                          }}
                          disabled={!urlInput && !scanError}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium border border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Clear URL"
                        >
                          <X className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      </div>

                      <div className="relative">
                        <Radar className="w-5 h-5 sm:w-6 sm:h-6 text-cyan-400 absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="https://example.com"
                          autoFocus
                          className="w-full pl-12 sm:pl-14 pr-5 py-4 sm:py-5 rounded-2xl bg-slate-950/85 border border-slate-700/80 text-base sm:text-lg md:text-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                        <div className="inline-flex items-center h-11 p-1 rounded-xl bg-slate-900/90 border border-slate-800 shrink-0">
                          <button
                            type="button"
                            onClick={() => setScanMode('single')}
                            className={`h-full px-3.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                              scanMode === 'single' ? 'bg-slate-800 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Single URL
                          </button>
                          <button
                            type="button"
                            onClick={() => setScanMode('crawl')}
                            className={`h-full px-3.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                              scanMode === 'crawl' ? 'bg-slate-800 text-violet-200' : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Full Crawl
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setShowAdvanced((v) => !v)}
                          className={`inline-flex items-center justify-center gap-1.5 h-11 px-3.5 text-xs font-medium rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            showAdvanced
                              ? 'border-cyan-400/50 bg-cyan-500/10 text-cyan-200'
                              : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:text-slate-100'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Advanced Options</span>
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={isScanning}
                        className="h-11 px-7 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 w-full sm:w-auto"
                      >
                        {isScanning ? 'Analyzing...' : 'Analyze Website'}
                      </button>
                    </div>
                  </form>

                  {showAdvanced && (
                    <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="text-slate-400">Primary Keyword</span>
                        <input
                          type="text"
                          value={settings.crawl.primaryKeyword}
                          onChange={(e) =>
                            handleUpdateSettings({
                              ...settings,
                              crawl: { ...settings.crawl, primaryKeyword: e.target.value },
                            })
                          }
                          placeholder="e.g. technical seo"
                          className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Secondary Keywords</span>
                        <input
                          type="text"
                          value={settings.crawl.secondaryKeywords}
                          onChange={(e) =>
                            handleUpdateSettings({
                              ...settings,
                              crawl: { ...settings.crawl, secondaryKeywords: e.target.value },
                            })
                          }
                          placeholder="comma, separated"
                          className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Max Crawl Pages</span>
                        <input
                          type="number"
                          min={2}
                          max={50}
                          value={settings.crawl.maxPages}
                          onChange={(e) =>
                            handleUpdateSettings({
                              ...settings,
                              crawl: { ...settings.crawl, maxPages: Number(e.target.value) || 12 },
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100 font-mono tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Max Depth</span>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={settings.crawl.maxDepth}
                          onChange={(e) =>
                            handleUpdateSettings({
                              ...settings,
                              crawl: { ...settings.crawl, maxDepth: Number(e.target.value) || 2 },
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-slate-100 font-mono tabular-nums"
                        />
                      </label>
                    </div>
                  )}

                  {isScanning && progress && (
                    <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-cyan-300 font-medium">
                          <Activity className="w-3.5 h-3.5" />
                          <span>{progress.paused ? 'Paused' : progress.phase}</span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-400 tabular-nums font-mono">
                          <span>{progress.requestsCompleted} reqs</span>
                          <span>{progress.pagesDone}/{progress.pagesTotal} pages</span>
                          <span>{(progress.bytesTransferred / 1024).toFixed(1)} KB</span>
                          <span>{progress.percent}%</span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-300"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-slate-500 truncate max-w-lg">{progress.currentUrl}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleTogglePause}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-700 text-slate-200 hover:border-cyan-400/50 cursor-pointer"
                          >
                            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                            {isPaused ? 'Resume' : 'Pause'}
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelScan}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Square className="w-3 h-3" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {scanError && (
                    <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{scanError}</span>
                    </div>
                  )}

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
                    <span className="text-slate-500">Quick test:</span>
                    {['https://example.com', 'https://developer.mozilla.org', 'https://wikipedia.org'].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setUrlInput(sample);
                          handleAnalyze(undefined, sample);
                        }}
                        className="px-3 py-1 rounded-lg border border-slate-800 bg-slate-900/60 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer"
                      >
                        {sample.replace('https://', '')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Subtle capability overview beneath the large URL input */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-xl p-5 glass-panel space-y-1.5">
                    <h2 className="text-sm font-semibold text-cyan-300">Standalone Manifest V3</h2>
                    <p className="text-slate-400 leading-relaxed">
                      Runs natively inside Chrome Developer Mode using your direct internet connection with zero backend server required.
                    </p>
                  </div>
                  <div className="rounded-xl p-5 glass-panel space-y-1.5">
                    <h2 className="text-sm font-semibold text-violet-300">Complete Honest Audits</h2>
                    <p className="text-slate-400 leading-relaxed">
                      SEO, crawler, schema, speed, security headers, DNS, RDAP, broken links, tech stack, accessibility, and competitor comparisons.
                    </p>
                  </div>
                  <div className="rounded-xl p-5 glass-panel space-y-1.5">
                    <h2 className="text-sm font-semibold text-emerald-300">Exports &amp; Local Workspace</h2>
                    <p className="text-slate-400 leading-relaxed">
                      Real PDF, CSV, Excel TSV, JSON, and Markdown exports plus IndexedDB workspace history and scan comparisons.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            /* Active Report Dashboard */
            <div className="space-y-5">
              {/* Report Header + Export Controls */}
              <div className="rounded-xl p-4 glass-panel flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono text-cyan-300">HTTP {report.statusCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{report.protocol}</span>
                    <span aria-hidden="true">·</span>
                    <span>{report.crawlStats.pagesAnalyzed} page(s)</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{(report.crawlStats.durationMs / 1000).toFixed(1)}s</span>
                  </div>
                  <h1 className="font-display text-xl font-bold text-slate-100 truncate">
                    {report.domain}
                  </h1>
                  <div className="text-xs text-slate-400 truncate font-mono">{report.finalUrl}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => exportReportPdf(report)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => exportReportCsv(report, settings.exportColumns)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExcelCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Copy for Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => exportReportJson(report)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50 cursor-pointer whitespace-nowrap"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToWorkspace}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-violet-600/90 hover:bg-violet-500 text-white cursor-pointer whitespace-nowrap"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    Save to Workspace
                  </button>
                </div>
              </div>

              {/* Quick Analysis Navigation Buttons */}
              <div className="flex flex-wrap gap-2">
                {reportNavButtons.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setActiveNav(btn.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      activeNav === btn.id
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              {/* Active Report Module */}
              {activeNav === 'overview' && (
                <div className="space-y-5">
                  <ScoreCardsGrid
                    scores={report.scores}
                    visibleCards={settings.visibleCards}
                    onSelectCategory={handleSelectScoreCategory}
                  />

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-xl p-5 glass-panel space-y-2.5">
                      <h3 className="text-sm font-semibold text-slate-100">Scoring Methodology</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">{report.scoringMethodology}</p>
                    </div>
                    <div className="rounded-xl p-5 glass-panel space-y-2">
                      <h3 className="text-sm font-semibold text-slate-100">Scope &amp; Data Limitations</h3>
                      <ul className="text-xs text-slate-400 space-y-1 list-disc list-inside leading-relaxed">
                        {report.limitations.map((lim, i) => (
                          <li key={i}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {activeNav === 'hosting' && <HostingDnsSslSection report={report} />}
              {activeNav === 'seo' && <OnPageSeoDeepSection report={report} />}
              {activeNav === 'keywords' && <KeywordsAiSearchSection report={report} />}
              {activeNav === 'social-businesses' && (
                <SocialAndBusinessesSection
                  report={report}
                  settings={settings}
                  onUpdateSocialBusinesses={(updated) =>
                    setReport((prev) => (prev ? { ...prev, socialAndBusinesses: updated } : prev))
                  }
                />
              )}
              {activeNav === 'speed' && <SpeedMobileSection report={report} />}
              {activeNav === 'security' && <SecurityHeadersSection report={report} />}
              {activeNav === 'links' && <BrokenLinksSection report={report} />}
              {activeNav === 'tech' && <TechStackSection report={report} />}
              {activeNav === 'schema' && <StructuredDataSection report={report} />}
              {activeNav === 'accessibility' && <AccessibilityImagesSection report={report} />}
              {activeNav === 'traffic' && <OffPageSeoDeepSection report={report} settings={settings} />}
              {activeNav === 'competitors' && (
                <CompetitorsSection
                  report={report}
                  onAddCompetitor={handleAddCompetitor}
                  onRemoveCompetitor={handleRemoveCompetitor}
                  loadingCompetitor={loadingCompetitor}
                />
              )}
              {activeNav === 'actions' && (
                <OptimizationCenterSection
                  report={report}
                  settings={settings}
                  onToggleFixed={handleToggleActionFixed}
                  onRecheck={() => handleAnalyze(undefined, report.targetUrl)}
                  onSaveWorkspace={handleSaveToWorkspace}
                />
              )}
            </div>
          )}
        </main>

        {/* Footer with required copyright & LinkedIn link */}
        <footer className="mt-10 border-t border-slate-800/80 px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <a
            href={OWNER_LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-cyan-300 transition-colors"
          >
            <span>© Bikash Ahammed • Website Analyser Pro</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <span className="text-slate-500">
            {isExtension ? 'Standalone Manifest V3 Extension' : 'Live Demo • Package Ready for Chrome Developer Mode'}
          </span>
        </footer>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-cyan-400/40 text-xs font-medium text-cyan-200 shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
