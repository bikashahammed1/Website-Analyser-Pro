import React, { useEffect, useState } from 'react';
import { Download, Trash2, ExternalLink, Search, ArrowRightLeft, FolderOpen, Save, Check, RotateCcw } from 'lucide-react';
import type { AnalysisReport, AppSettings } from '../engine/types';
import { exportReportJson } from '../engine/exports';
import { safeHref } from './BrandMark';

export function WorkspaceView({
  reports,
  activeId,
  onLoad,
  onDelete,
  onRename,
  onClearAll,
}: {
  reports: AnalysisReport[];
  activeId: string | null;
  onLoad: (report: AnalysisReport) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onClearAll: () => void;
}) {
  const [query, setQuery] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const filtered = reports.filter(
    (r) =>
      r.name.toLowerCase().includes(query.toLowerCase()) ||
      r.domain.toLowerCase().includes(query.toLowerCase()) ||
      r.finalUrl.toLowerCase().includes(query.toLowerCase())
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]
    );
  };

  const compared = compareIds
    .map((id) => reports.find((r) => r.id === id))
    .filter((r): r is AnalysisReport => Boolean(r));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Workspace & Scan History</h2>
          <p className="text-xs text-slate-400">
            Stored locally in IndexedDB inside your browser. Zero website data leaves your device by default.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved reports"
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-900/80 border border-slate-700/70 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
          </div>
          {reports.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {compared.length === 2 && (
        <div className="rounded-xl p-4 glass-panel space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
              <ArrowRightLeft className="w-4 h-4" />
              Scan Comparison
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Clear selection
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="text-left py-2 pr-3">Metric</th>
                  <th className="text-right py-2 px-3">{compared[0].name}</th>
                  <th className="text-right py-2 px-3">{compared[1].name}</th>
                  <th className="text-right py-2 pl-3">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {(['overall', 'seo', 'performance', 'security', 'mobile', 'technical', 'content'] as const).map((k) => {
                  const a = compared[0].scores[k].score;
                  const b = compared[1].scores[k].score;
                  const delta = a !== null && b !== null ? b - a : null;
                  return (
                    <tr key={k}>
                      <td className="py-2 pr-3 text-slate-300">{compared[0].scores[k].label}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-200">{a ?? 'N/A'}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-200">{b ?? 'N/A'}</td>
                      <td
                        className={`py-2 pl-3 text-right font-mono ${
                          delta === null ? 'text-slate-500' : delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {delta === null ? '—' : delta > 0 ? `+${delta}` : delta}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl p-10 glass-panel text-center space-y-2">
          <FolderOpen className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-slate-200">No saved reports yet</p>
          <p className="text-xs text-slate-400">
            Analyze a website and click Save to Workspace to keep history and compare scans over time.
          </p>
        </div>
      ) : (
        <div className="rounded-xl glass-panel overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="text-left py-2.5 px-4">Report</th>
                <th className="text-left py-2.5 px-3">Mode</th>
                <th className="text-right py-2.5 px-3">Overall</th>
                <th className="text-right py-2.5 px-3">SEO</th>
                <th className="text-right py-2.5 px-3">Pages</th>
                <th className="text-left py-2.5 px-3">Date</th>
                <th className="text-right py-2.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((r) => {
                const isSelected = compareIds.includes(r.id);
                const href = safeHref(r.finalUrl);
                return (
                  <tr
                    key={r.id}
                    className={`hover:bg-slate-800/40 transition-colors ${activeId === r.id ? 'bg-cyan-500/5' : ''}`}
                  >
                    <td className="py-2.5 px-4 max-w-[260px]">
                      {editingId === r.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="px-2 py-1 rounded bg-slate-900 border border-cyan-500/50 text-xs text-slate-100 w-full"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editValue.trim()) onRename(r.id, editValue.trim());
                              setEditingId(null);
                            }}
                            className="text-cyan-300 text-xs font-medium cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={() => onLoad(r)}
                            className="font-medium text-slate-100 hover:text-cyan-300 transition-colors truncate block max-w-full text-left cursor-pointer"
                          >
                            {r.name}
                          </button>
                          <div className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                            <span>{r.domain}</span>
                            {href && (
                              <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-300">
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 capitalize">{r.scanMode}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-cyan-300">
                      {r.scores.overall.score ?? 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {r.scores.seo.score ?? 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                      {r.crawlStats.pagesAnalyzed}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 tabular-nums whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCompare(r.id)}
                          className={`text-[11px] font-medium px-2 py-1 rounded border cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                              : 'border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {isSelected ? 'Comparing' : 'Compare'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(r.id);
                            setEditValue(r.name);
                          }}
                          className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => exportReportJson(r)}
                          className="text-slate-400 hover:text-cyan-300 cursor-pointer"
                          title="Export JSON"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(r.id)}
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Delete report"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SettingsView({
  settings,
  onChange,
  onReset,
  isExtension,
}: {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onReset: () => void;
  isExtension: boolean;
}) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const handleSave = () => {
    onChange(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleDiscard = () => {
    setDraft(settings);
    setSavedNotice(false);
  };

  const updateCrawl = (patch: Partial<AppSettings['crawl']>) =>
    setDraft((prev) => ({ ...prev, crawl: { ...prev.crawl, ...patch } }));
  const updateModules = (patch: Partial<AppSettings['enabledModules']>) =>
    setDraft((prev) => ({ ...prev, enabledModules: { ...prev.enabledModules, ...patch } }));
  const updateCols = (patch: Partial<AppSettings['exportColumns']>) =>
    setDraft((prev) => ({ ...prev, exportColumns: { ...prev.exportColumns, ...patch } }));

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Settings, Privacy & Chrome Extension</h2>
          <p className="text-xs text-slate-400">
            Configure theme variants, default crawl limits, export columns, optional API keys, and extension installation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-300 hover:border-slate-500 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Discard
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-300 hover:border-rose-400/50 hover:text-rose-300 cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty && !savedNotice}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              savedNotice
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                : isDirty
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow-lg shadow-cyan-500/20 hover:opacity-95'
                  : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {savedNotice ? 'Saved!' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Standalone Chrome Extension Install Card */}
      {!isExtension && (
        <div className="rounded-xl p-5 glass-panel space-y-1.5">
          <h3 className="text-sm font-semibold text-cyan-300">
            Standalone Chrome Extension (Manifest V3)
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
            Use the <span className="text-slate-100 font-medium">Download Extension ZIP</span> button in the sidebar menu (demo only), unzip the package, open{' '}
            <code className="font-mono text-cyan-200">chrome://extensions</code>, enable{' '}
            <span className="text-slate-100 font-medium">Developer mode</span>, and click{' '}
            <span className="text-slate-100 font-medium">Load unpacked</span>. Clicking the extension icon opens its own dedicated dashboard tab and uses your direct internet connection with no backend server required.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Appearance & Theme */}
        <div className="rounded-xl p-5 glass-panel space-y-4">
          <h3 className="text-sm font-semibold text-slate-100">Cosmic Theme Variant</h3>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'midnight', label: 'Midnight Cyan' },
                { id: 'nebula', label: 'Nebula Violet' },
                { id: 'emerald', label: 'Aurora Emerald' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, themeVariant: t.id }))}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  draft.themeVariant === t.id
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-800/80">
            <label className="text-xs font-medium text-slate-300 block mb-2">Default Scan Mode</label>
            <div className="flex gap-2">
              {(['single', 'crawl'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, defaultScanMode: m }))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    draft.defaultScanMode === m
                      ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                      : 'border-slate-700/80 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {m === 'single' ? 'Single URL Analysis' : 'Full Website Crawl'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Enabled Modules */}
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Active Analysis Modules</h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {(
              [
                ['dns', 'DNS-over-HTTPS Lookup'],
                ['rdap', 'RDAP Domain Info'],
                ['brokenLinks', 'Broken Links Check'],
                ['structuredData', 'Structured Data (JSON-LD)'],
                ['accessibility', 'Accessibility Checks'],
                ['technologies', 'Technology Detection'],
                ['security', 'Security & Headers'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enabledModules[key]}
                  onChange={(e) => updateModules({ [key]: e.target.checked })}
                  className="accent-cyan-400 rounded"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Crawl Limits */}
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Default Crawl Settings</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Max Pages (2–50)</span>
              <input
                type="number"
                min={2}
                max={50}
                value={draft.crawl.maxPages}
                onChange={(e) => updateCrawl({ maxPages: Number(e.target.value) || 10 })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Max Depth (1–5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={draft.crawl.maxDepth}
                onChange={(e) => updateCrawl({ maxDepth: Number(e.target.value) || 2 })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Request Delay (ms)</span>
              <input
                type="number"
                min={0}
                max={5000}
                step={50}
                value={draft.crawl.delayMs}
                onChange={(e) => updateCrawl({ delayMs: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Timeout (ms)</span>
              <input
                type="number"
                min={2000}
                max={25000}
                step={500}
                value={draft.crawl.timeoutMs}
                onChange={(e) => updateCrawl({ timeoutMs: Number(e.target.value) || 12000 })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Max Retries (0–3)</span>
              <input
                type="number"
                min={0}
                max={3}
                value={draft.crawl.retries}
                onChange={(e) => updateCrawl({ retries: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Broken Link Check Limit</span>
              <input
                type="number"
                min={0}
                max={40}
                value={draft.crawl.checkLinksLimit}
                onChange={(e) => updateCrawl({ checkLinksLimit: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Include URL Pattern (regex)</span>
              <input
                type="text"
                value={draft.crawl.includePattern}
                onChange={(e) => updateCrawl({ includePattern: e.target.value })}
                placeholder="e.g. /blog/"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Exclude URL Pattern (regex)</span>
              <input
                type="text"
                value={draft.crawl.excludePattern}
                onChange={(e) => updateCrawl({ excludePattern: e.target.value })}
                placeholder="e.g. /admin|/tag/"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.crawl.sameDomainOnly}
                onChange={(e) => updateCrawl({ sameDomainOnly: e.target.checked })}
                className="accent-cyan-400"
              />
              Same-domain only
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.crawl.discoverSitemap}
                onChange={(e) => updateCrawl({ discoverSitemap: e.target.checked })}
                className="accent-cyan-400"
              />
              Discover sitemap.xml
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.crawl.respectRobots}
                onChange={(e) => updateCrawl({ respectRobots: e.target.checked })}
                className="accent-cyan-400"
              />
              Respect robots.txt
            </label>
          </div>
        </div>

        {/* Export Columns & Optional AI Key */}
        <div className="rounded-xl p-5 glass-panel space-y-4">
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-100">Export Columns (CSV & Excel)</h3>
            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              {(
                [
                  ['status', 'Status'],
                  ['value', 'Detected Value'],
                  ['recommended', 'Recommended'],
                  ['description', 'Description'],
                  ['solution', 'Solution'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.exportColumns[k]}
                    onChange={(e) => updateCols({ [k]: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Optional AI SEO Assistant</h3>
              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.aiAssistant.enabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      aiAssistant: { ...prev.aiAssistant, enabled: e.target.checked },
                    }))
                  }
                  className="accent-violet-400"
                />
                Enable (BYO Key)
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              Core Website Analyser Pro never requires an AI API key. If enabled, your key stays locally inside your browser and is excluded from all logs and exported reports.
            </p>
            {draft.aiAssistant.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
                <select
                  value={draft.aiAssistant.provider}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      aiAssistant: {
                        ...prev.aiAssistant,
                        provider: e.target.value as 'gemini' | 'openai-compatible',
                      },
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100"
                >
                  <option value="gemini">Google AI (Gemini API)</option>
                  <option value="openai-compatible">OpenAI-compatible Endpoint</option>
                </select>
                <input
                  type="text"
                  value={draft.aiAssistant.model}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      aiAssistant: { ...prev.aiAssistant, model: e.target.value },
                    }))
                  }
                  placeholder="Model name"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono"
                />
                <input
                  type="password"
                  value={draft.aiAssistant.apiKey}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      aiAssistant: { ...prev.aiAssistant, apiKey: e.target.value },
                    }))
                  }
                  placeholder="Paste your local API key (never exported)"
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dashboard Cards, Data Retention & Optional Traffic APIs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Visible Dashboard Score Cards</h3>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
            {(
              [
                ['overall', 'Overall Score'],
                ['seo', 'SEO Audit'],
                ['performance', 'Performance'],
                ['security', 'Security & SSL'],
                ['mobile', 'Mobile Friendly'],
                ['technical', 'Technical SEO'],
                ['content', 'Content Quality'],
                ['health', 'Website Health'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.visibleCards[k] !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      visibleCards: { ...prev.visibleCards, [k]: e.target.checked },
                    }))
                  }
                  className="accent-cyan-400"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.notificationsEnabled}
                onChange={(e) => setDraft((prev) => ({ ...prev, notificationsEnabled: e.target.checked }))}
                className="accent-cyan-400"
              />
              Show completion notifications
            </label>
            <label className="flex items-center gap-2 text-slate-400">
              <span>Max saved reports:</span>
              <select
                value={draft.dataRetentionLimit}
                onChange={(e) => setDraft((prev) => ({ ...prev, dataRetentionLimit: Number(e.target.value) }))}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100 font-mono"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={0}>Unlimited</option>
              </select>
            </label>
          </div>
        </div>

        <div className="rounded-xl p-5 glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Optional Field Data &amp; Authority APIs</h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Optional BYO keys for Google PageSpeed/CrUX field data and OpenPageRank domain authority. Stored strictly locally inside your browser and never exported.
          </p>
          <input
            type="password"
            value={draft.trafficApis.pageSpeedApiKey}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                trafficApis: { ...prev.trafficApis, pageSpeedApiKey: e.target.value },
              }))
            }
            placeholder="Optional PageSpeed Insights API Key"
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 font-mono"
          />
          <input
            type="password"
            value={draft.trafficApis.openPageRankApiKey || ''}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                trafficApis: { ...prev.trafficApis, openPageRankApiKey: e.target.value },
              }))
            }
            placeholder="Optional OpenPageRank API Key (Off-Page SEO)"
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 font-mono"
          />
          <textarea
            rows={2}
            value={draft.trafficApis.backlinksNote}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                trafficApis: { ...prev.trafficApis, backlinksNote: e.target.value },
              }))
            }
            placeholder="Optional workspace note for Search Console / Ahrefs / Semrush references"
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
          />
        </div>
      </div>

      {/* Privacy & Permissions Transparency */}
      <div className="rounded-xl p-5 glass-panel space-y-2 text-xs text-slate-300">
        <h3 className="text-sm font-semibold text-slate-100">Privacy & Permissions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-400 leading-relaxed pt-1">
          <p>
            <span className="text-slate-200 font-medium">tabs / activeTab / scripting:</span> Opens the dedicated dashboard tab and reads live Core Web Vitals, layout overflow, and form labels only when you trigger an audit.
          </p>
          <p>
            <span className="text-slate-200 font-medium">storage / unlimitedStorage:</span> Saves your settings, scan history, and full multi-page crawl reports locally in IndexedDB and chrome.storage.local.
          </p>
          <p>
            <span className="text-slate-200 font-medium">host_permissions:</span> Performs direct HTTP/HEAD requests over your internet connection for target pages, robots.txt, sitemap.xml, and broken links.
          </p>
          <p>
            <span className="text-slate-200 font-medium">Zero tracking:</span> No background polling, no browsing history collection, no cookies or passwords stored, and no default external data uploads.
          </p>
        </div>
      </div>

      {/* Bottom Save Bar */}
      <div className="sticky bottom-3 z-20 rounded-xl p-3.5 glass-panel border border-slate-700/80 flex flex-wrap items-center justify-between gap-3 bg-slate-950/90 backdrop-blur-md">
        <div className="text-xs">
          {savedNotice ? (
            <span className="text-emerald-300 font-medium inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              All settings saved successfully.
            </span>
          ) : isDirty ? (
            <span className="text-amber-300 font-medium">You have unsaved changes.</span>
          ) : (
            <span className="text-slate-400">All settings are up to date.</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-300 hover:border-slate-500 cursor-pointer"
            >
              Discard Changes
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty && !savedNotice}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              savedNotice
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                : isDirty
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow-lg shadow-cyan-500/25 hover:opacity-95'
                  : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {savedNotice ? 'Saved!' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
