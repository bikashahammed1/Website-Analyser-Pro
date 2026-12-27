/**
 * Website Analyser Pro — Background Service Worker (Manifest V3)
 * Owner: Bikash Ahammed (https://www.linkedin.com/in/bikash-ahammed-b351b7443)
 *
 * Uses the user's direct internet connection through Chrome.
 * Zero mandatory servers, zero API keys, zero background polling.
 */

const DASHBOARD_PATH = 'dashboard.html';

// Open dedicated dashboard tab when clicking the extension icon
chrome.action.onClicked.addListener(async (tab) => {
  const url = chrome.runtime.getURL(DASHBOARD_PATH);
  const existing = await chrome.tabs.query({ url: `${url}*` });
  if (existing.length > 0 && existing[0].id != null) {
    await chrome.tabs.update(existing[0].id, { active: true });
    if (existing[0].windowId != null) {
      await chrome.windows.update(existing[0].windowId, { focused: true });
    }
    return;
  }
  const targetQuery =
    tab?.url && /^https?:\/\//i.test(tab.url)
      ? `?inspect=${encodeURIComponent(tab.url)}`
      : '';
  await chrome.tabs.create({ url: `${url}${targetQuery}` });
});

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function headersToObject(headers) {
  const obj = {};
  headers.forEach((value, key) => {
    obj[key.toLowerCase()] = value;
  });
  return obj;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleFetchUrl(payload) {
  const {
    url: initialUrl,
    method = 'GET',
    timeoutMs = 15000,
    retries = 1,
    includeBody = true,
    maxBytes = 5_000_000,
  } = payload || {};

  if (!isSafeHttpUrl(initialUrl)) {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  let lastError = null;
  for (let attempt = 0; attempt <= Math.min(retries, 3); attempt++) {
    const startTime = performance.now();
    try {
      const redirectChain = [];
      let currentUrl = initialUrl;
      let res = null;
      const maxRedirects = 8;

      for (let hop = 0; hop < maxRedirects; hop++) {
        res = await fetchWithTimeout(
          currentUrl,
          {
            method,
            redirect: 'manual',
            cache: 'no-store',
            credentials: 'omit',
          },
          timeoutMs
        );

        // In Chrome extension service worker, manual redirects may expose status 3xx or opaqueredirect
        if (res.type === 'opaqueredirect') {
          // Fallback to follow mode to capture final destination & response
          res = await fetchWithTimeout(
            initialUrl,
            {
              method,
              redirect: 'follow',
              cache: 'no-store',
              credentials: 'omit',
            },
            timeoutMs
          );
          if (res.url && res.url !== initialUrl) {
            redirectChain.push({ url: initialUrl, status: 302, location: res.url });
          }
          break;
        }

        const loc = res.headers.get('location');
        if (res.status >= 300 && res.status < 400 && loc) {
          const nextUrl = new URL(loc, currentUrl).toString();
          redirectChain.push({ url: currentUrl, status: res.status, location: nextUrl });
          if (!isSafeHttpUrl(nextUrl)) {
            throw new Error(`Unsafe redirect destination blocked: ${nextUrl}`);
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }

      if (
        attempt < Math.min(retries, 3) &&
        (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504)
      ) {
        throw new Error(`Transient HTTP ${res.status}`);
      }

      const ttfbMs = Math.round(performance.now() - startTime);
      const headers = headersToObject(res.headers);
      let body = '';
      let byteLength = 0;
      let truncated = false;

      if (includeBody && method === 'GET' && res.body) {
        const reader = res.body.getReader();
        const chunks = [];
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          byteLength += value.byteLength;
          if (byteLength > maxBytes) {
            truncated = true;
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
        const merged = new Uint8Array(chunks.reduce((acc, c) => acc + c.byteLength, 0));
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        body = new TextDecoder('utf-8', { fatal: false }).decode(merged);
      } else if (includeBody && method === 'GET') {
        const text = await res.text();
        byteLength = new TextEncoder().encode(text).byteLength;
        body = byteLength > maxBytes ? text.slice(0, maxBytes) : text;
        truncated = byteLength > maxBytes;
      }

      const totalMs = Math.round(performance.now() - startTime);
      const contentLengthHeader = Number(headers['content-length'] || 0);

      return {
        ok: true,
        url: initialUrl,
        finalUrl: res.url || currentUrl,
        status: res.status,
        statusText: res.statusText || '',
        headers,
        redirectChain,
        body,
        byteLength: byteLength || contentLengthHeader,
        truncated,
        contentType: headers['content-type'] || '',
        timing: {
          dnsMs: null,
          connectMs: null,
          ttfbMs,
          totalMs,
        },
        ssl: null,
        source: 'chrome-extension',
      };
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  return {
    ok: false,
    url: initialUrl,
    finalUrl: initialUrl,
    status: 0,
    error: lastError?.name === 'AbortError' ? `Request timed out after ${timeoutMs}ms` : String(lastError?.message || lastError),
    headers: {},
    redirectChain: [],
    body: '',
    byteLength: 0,
    timing: { dnsMs: null, connectMs: null, ttfbMs: null, totalMs: null },
    source: 'chrome-extension',
  };
}

async function handleDnsLookup(domain) {
  const cleanDomain = String(domain || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanDomain)) {
    throw new Error('Invalid domain name.');
  }
  const types = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA'];
  const records = {};

  await Promise.all(
    types.map(async (type) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetchWithTimeout(
            `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(cleanDomain)}&type=${type}`,
            { headers: { Accept: 'application/dns-json' } },
            8000
          );
          if (!res.ok) continue;
          const data = await res.json();
          records[type] = (data.Answer || [])
            .map((ans) => ({
              name: ans.name,
              type: type,
              ttl: ans.TTL,
              data: String(ans.data),
            }))
            .sort((a, b) => a.data.localeCompare(b.data) || a.name.localeCompare(b.name));
          return;
        } catch {
          // retry once
        }
      }
      records[type] = [];
    })
  );

  return {
    ok: true,
    domain: cleanDomain,
    records,
    provider: 'Cloudflare DNS-over-HTTPS',
  };
}

async function handleRdapLookup(domain) {
  const cleanDomain = String(domain || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanDomain)) {
    throw new Error('Invalid domain name.');
  }
  try {
    let res = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await fetchWithTimeout(
          `https://rdap.org/domain/${encodeURIComponent(cleanDomain)}`,
          { headers: { Accept: 'application/rdap+json' } },
          10000
        );
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!res) throw lastErr || new Error('RDAP lookup unavailable.');
    if (!res.ok) {
      return { ok: false, domain: cleanDomain, error: `RDAP returned HTTP ${res.status}` };
    }
    const data = await res.json();
    const events = Array.isArray(data.events) ? data.events : [];
    const created = events.find((e) => e.eventAction === 'registration')?.eventDate || null;
    const expires = events.find((e) => e.eventAction === 'expiration')?.eventDate || null;
    const updated = events.find((e) => e.eventAction === 'last changed')?.eventDate || null;
    const nameservers = Array.isArray(data.nameservers)
      ? data.nameservers.map((n) => n.ldhName).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b)))
      : [];
    const registrarEntity = Array.isArray(data.entities)
      ? data.entities.find((e) => Array.isArray(e.roles) && e.roles.includes('registrar'))
      : null;
    let registrar = null;
    if (registrarEntity?.vcardArray?.[1]) {
      const fn = registrarEntity.vcardArray[1].find((item) => item[0] === 'fn');
      registrar = fn?.[3] || null;
    }
    return {
      ok: true,
      domain: cleanDomain,
      registrar,
      created,
      expires,
      updated,
      nameservers,
      status: Array.isArray(data.status) ? [...data.status].sort((a, b) => String(a).localeCompare(String(b))) : [],
      source: 'RDAP (rdap.org)',
    };
  } catch (err) {
    return { ok: false, domain: cleanDomain, error: String(err?.message || err) };
  }
}

async function handleInspectActiveTab(targetUrl) {
  const tabs = await chrome.tabs.query({ lastFocusedWindow: true });
  let tab = tabs.find((t) => targetUrl && t.url && t.url.startsWith(targetUrl.split('#')[0]));
  if (!tab) {
    tab = tabs.find((t) => t.active && t.url && /^https?:\/\//i.test(t.url));
  }
  if (!tab || tab.id == null) {
    return { ok: false, error: 'No matching open tab found for live DOM inspection.' };
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content.js'],
  });
  return {
    ok: true,
    tabUrl: tab.url,
    telemetry: results?.[0]?.result || null,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type, payload } = message || {};

  if (type === 'WA_PING') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return false;
  }

  if (type === 'WA_FETCH_URL') {
    handleFetchUrl(payload)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (type === 'WA_DNS_LOOKUP') {
    handleDnsLookup(payload?.domain)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (type === 'WA_RDAP_LOOKUP') {
    handleRdapLookup(payload?.domain)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (type === 'WA_INSPECT_ACTIVE_TAB') {
    handleInspectActiveTab(payload?.url)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  return false;
});
