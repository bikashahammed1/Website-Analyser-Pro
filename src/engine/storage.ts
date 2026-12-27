import type { AnalysisReport, AppSettings } from './types';

const DB_NAME = 'WebsiteAnalyzerWorkspace';
const DB_VERSION = 1;
const STORE_REPORTS = 'reports';
const SETTINGS_KEY = 'wa_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  themeVariant: 'midnight',
  defaultScanMode: 'single',
  crawl: {
    maxPages: 12,
    maxDepth: 2,
    sameDomainOnly: true,
    includePattern: '',
    excludePattern: '',
    delayMs: 250,
    timeoutMs: 12000,
    retries: 1,
    discoverSitemap: true,
    respectRobots: true,
    checkLinksLimit: 25,
    primaryKeyword: '',
    secondaryKeywords: '',
  },
  enabledModules: {
    dns: true,
    rdap: true,
    brokenLinks: true,
    structuredData: true,
    accessibility: true,
    technologies: true,
    security: true,
  },
  exportColumns: {
    status: true,
    value: true,
    recommended: true,
    description: true,
    solution: true,
  },
  visibleCards: {
    overall: true,
    seo: true,
    performance: true,
    security: true,
    mobile: true,
    technical: true,
    content: true,
    health: true,
  },
  dataRetentionLimit: 25,
  notificationsEnabled: true,
  aiAssistant: {
    enabled: false,
    provider: 'gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    apiKey: '',
    model: 'gemini-2.5-flash',
  },
  trafficApis: {
    cruxApiKey: '',
    pageSpeedApiKey: '',
    openPageRankApiKey: '',
    backlinksNote: '',
  },
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_REPORTS)) {
        const store = db.createObjectStore(STORE_REPORTS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('domain', 'domain', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveReportToWorkspace(report: AnalysisReport, retentionLimit?: number): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_REPORTS, 'readwrite');
    tx.objectStore(STORE_REPORTS).put(report);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });

  if (retentionLimit && retentionLimit > 0) {
    const all = await loadWorkspaceReports();
    if (all.length > retentionLimit) {
      const toRemove = all.slice(retentionLimit);
      for (const old of toRemove) {
        await deleteWorkspaceReport(old.id);
      }
    }
  }
}

export async function loadWorkspaceReports(): Promise<AnalysisReport[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REPORTS, 'readonly');
      const req = tx.objectStore(STORE_REPORTS).getAll();
      req.onsuccess = () => {
        db.close();
        const list = (req.result as AnalysisReport[]) || [];
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(list);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteWorkspaceReport(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_REPORTS, 'readwrite');
    tx.objectStore(STORE_REPORTS).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function clearAllWorkspaceReports(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_REPORTS, 'readwrite');
    tx.objectStore(STORE_REPORTS).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      crawl: { ...DEFAULT_SETTINGS.crawl, ...(parsed.crawl || {}) },
      enabledModules: { ...DEFAULT_SETTINGS.enabledModules, ...(parsed.enabledModules || {}) },
      exportColumns: { ...DEFAULT_SETTINGS.exportColumns, ...(parsed.exportColumns || {}) },
      visibleCards: { ...DEFAULT_SETTINGS.visibleCards, ...(parsed.visibleCards || {}) },
      dataRetentionLimit: typeof parsed.dataRetentionLimit === 'number' ? parsed.dataRetentionLimit : DEFAULT_SETTINGS.dataRetentionLimit,
      notificationsEnabled: typeof parsed.notificationsEnabled === 'boolean' ? parsed.notificationsEnabled : DEFAULT_SETTINGS.notificationsEnabled,
      aiAssistant: { ...DEFAULT_SETTINGS.aiAssistant, ...(parsed.aiAssistant || {}) },
      trafficApis: { ...DEFAULT_SETTINGS.trafficApis, ...(parsed.trafficApis || {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
  const winChrome = (globalThis as { chrome?: { storage?: { local?: { set: (items: Record<string, unknown>) => void } } } }).chrome;
  if (winChrome?.storage?.local?.set) {
    winChrome.storage.local.set({ [SETTINGS_KEY]: settings });
  }
}
