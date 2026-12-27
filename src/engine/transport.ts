import type { DnsResult, FetchResponse, LiveTabTelemetry, RdapResult, RuntimeMode } from './types';

declare const chrome:
  | {
      runtime?: {
        id?: string;
        sendMessage?: (msg: unknown, cb: (response: unknown) => void) => void;
        lastError?: { message?: string };
      };
      storage?: {
        local?: {
          get: (keys: string | string[], cb: (items: Record<string, unknown>) => void) => void;
          set: (items: Record<string, unknown>, cb?: () => void) => void;
        };
      };
    }
  | undefined;

export function getRuntimeMode(): RuntimeMode {
  if (typeof chrome !== 'undefined' && chrome?.runtime?.id && chrome?.runtime?.sendMessage) {
    return 'chrome-extension';
  }
  return 'web-demo';
}

function sendExtensionMessage<T>(type: string, payload?: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome?.runtime?.sendMessage) {
      reject(new Error('Chrome extension runtime is not available.'));
      return;
    }
    chrome.runtime.sendMessage({ type, payload }, (response) => {
      if (chrome.runtime?.lastError) {
        reject(new Error(chrome.runtime.lastError.message || 'Extension message error.'));
        return;
      }
      resolve(response as T);
    });
  });
}

export async function fetchTargetUrl(options: {
  url: string;
  method?: 'GET' | 'HEAD';
  timeoutMs?: number;
  retries?: number;
  includeBody?: boolean;
  inspectSsl?: boolean;
}): Promise<FetchResponse> {
  const mode = getRuntimeMode();
  if (mode === 'chrome-extension') {
    return sendExtensionMessage<FetchResponse>('WA_FETCH_URL', {
      url: options.url,
      method: options.method ?? 'GET',
      timeoutMs: options.timeoutMs ?? 12000,
      retries: options.retries ?? 1,
      includeBody: options.includeBody ?? true,
    });
  }

  const res = await fetch('/api/fetch-page', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: options.url,
      method: options.method ?? 'GET',
      timeoutMs: options.timeoutMs ?? 12000,
      retries: options.retries ?? 1,
      includeBody: options.includeBody ?? true,
      inspectSsl: options.inspectSsl ?? false,
    }),
  });

  if (!res.ok) {
    return {
      ok: false,
      url: options.url,
      finalUrl: options.url,
      status: res.status,
      error: `Demo proxy returned HTTP ${res.status}`,
      headers: {},
      redirectChain: [],
      body: '',
      byteLength: 0,
      timing: { dnsMs: null, connectMs: null, ttfbMs: null, totalMs: null },
      ssl: null,
      source: 'demo-proxy',
    };
  }
  return (await res.json()) as FetchResponse;
}

export async function lookupDns(domain: string): Promise<DnsResult> {
  const mode = getRuntimeMode();
  if (mode === 'chrome-extension') {
    return sendExtensionMessage<DnsResult>('WA_DNS_LOOKUP', { domain });
  }
  try {
    const res = await fetch(`/api/dns?domain=${encodeURIComponent(domain)}`);
    return (await res.json()) as DnsResult;
  } catch (err) {
    return {
      ok: false,
      domain,
      records: {},
      error: err instanceof Error ? err.message : 'DNS lookup failed.',
    };
  }
}

export async function lookupRdap(domain: string): Promise<RdapResult> {
  const mode = getRuntimeMode();
  if (mode === 'chrome-extension') {
    return sendExtensionMessage<RdapResult>('WA_RDAP_LOOKUP', { domain });
  }
  try {
    const res = await fetch(`/api/rdap?domain=${encodeURIComponent(domain)}`);
    return (await res.json()) as RdapResult;
  } catch (err) {
    return {
      ok: false,
      domain,
      error: err instanceof Error ? err.message : 'RDAP lookup failed.',
    };
  }
}

export async function inspectActiveTab(url?: string): Promise<LiveTabTelemetry | null> {
  if (getRuntimeMode() !== 'chrome-extension') return null;
  try {
    const result = await sendExtensionMessage<{ ok: boolean; telemetry?: LiveTabTelemetry | null }>(
      'WA_INSPECT_ACTIVE_TAB',
      { url }
    );
    return result?.ok && result.telemetry ? result.telemetry : null;
  } catch {
    return null;
  }
}
