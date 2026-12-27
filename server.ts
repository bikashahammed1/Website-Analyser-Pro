import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Strict private/reserved IPv4 & IPv6 detection to prevent SSRF
function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');

  // Handle IPv4-mapped IPv6
  if (normalized.startsWith('::ffff:')) {
    const v4Part = normalized.slice(7);
    if (net.isIPv4(v4Part)) return isPrivateOrReservedIp(v4Part);
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 192 && b === 0) return true; // IETF protocol
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // link-local
    }
    if (normalized.startsWith('ff')) return true; // multicast
    return false;
  }

  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local or internal hostnames are not permitted.');
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses are blocked.');
    }
    return parsed;
  }
  const lookups = await dns.lookup(host, { all: true });
  if (!lookups.length) {
    throw new Error(`Could not resolve hostname: ${host}`);
  }
  for (const entry of lookups) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error('Hostname resolved to a private or reserved IP address.');
    }
  }
  return parsed;
}

function inspectTlsCertificate(hostname: string, port = 443, timeoutMs = 4500): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val: Record<string, unknown> | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    try {
      const socket = tls.connect(
        {
          host: hostname,
          port,
          servername: hostname,
          rejectUnauthorized: false,
          timeout: timeoutMs,
        },
        () => {
          try {
            const cert = socket.getPeerCertificate(true);
            const protocol = socket.getProtocol();
            const cipher = socket.getCipher();
            const authorized = socket.authorized;
            const authError = socket.authorizationError || null;
            socket.end();

            if (!cert || !cert.valid_to) {
              done(null);
              return;
            }
            const validToDate = new Date(cert.valid_to);
            const daysRemaining = Math.floor((validToDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
            done({
              authorized,
              authorizationError: authError ? String(authError) : null,
              protocol: protocol || null,
              cipher: cipher?.name || null,
              subject: cert.subject?.CN || hostname,
              issuer: cert.issuer?.O || cert.issuer?.CN || null,
              validFrom: cert.valid_from || null,
              validTo: cert.valid_to || null,
              daysRemaining: Number.isFinite(daysRemaining) ? daysRemaining : null,
              serialNumber: cert.serialNumber || null,
              fingerprint256: cert.fingerprint256 || null,
            });
          } catch {
            socket.destroy();
            done(null);
          }
        }
      );

      socket.on('timeout', () => {
        socket.destroy();
        done(null);
      });
      socket.on('error', () => {
        socket.destroy();
        done(null);
      });
    } catch {
      done(null);
    }
  });
}

function normalizeDomain(input: string): string {
  const clean = input.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0].replace(/^www\./, '').replace(/\.$/, '');
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(clean)) {
    throw new Error('Invalid domain name.');
  }
  return clean;
}

const fetchBodySchema = z.object({
  url: z.string().min(4).max(2048),
  method: z.enum(['GET', 'HEAD']).optional().default('GET'),
  timeoutMs: z.number().int().min(1000).max(25000).optional().default(12000),
  retries: z.number().int().min(0).max(3).optional().default(1),
  includeBody: z.boolean().optional().default(true),
  inspectSsl: z.boolean().optional().default(false),
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'web-demo-proxy' });
  });

  // Safe HTTP/HEAD fetch proxy for live preview demos (Extension uses direct browser fetch instead)
  app.post('/api/fetch-page', async (req, res) => {
    const parsedInput = fetchBodySchema.safeParse(req.body);
    if (!parsedInput.success) {
      res.status(400).json({ ok: false, error: 'Invalid request parameters.' });
      return;
    }

    const { url: initialUrl, method, timeoutMs, retries, includeBody, inspectSsl } = parsedInput.data;
    const maxBytes = 5_000_000;
    let lastError: unknown = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const startTime = Date.now();
      try {
        let currentUrl = initialUrl;
        const redirectChain: Array<{ url: string; status: number; location: string }> = [];
        let response: Response | null = null;
        let finalParsedUrl: URL | null = null;

        for (let hop = 0; hop < 8; hop++) {
          finalParsedUrl = await validatePublicHttpUrl(currentUrl);
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          try {
            response = await fetch(finalParsedUrl.toString(), {
              method,
              redirect: 'manual',
              signal: controller.signal,
              headers: {
                'User-Agent': 'WebsiteAnalyzer/1.0 (+https://www.linkedin.com/in/bikash-ahammed-b351b7443)',
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
                'Accept-Language': 'en-US,en;q=0.9',
              },
            });
          } finally {
            clearTimeout(timer);
          }

          const loc = response.headers.get('location');
          if (response.status >= 300 && response.status < 400 && loc) {
            const nextUrl = new URL(loc, finalParsedUrl.toString()).toString();
            redirectChain.push({ url: finalParsedUrl.toString(), status: response.status, location: nextUrl });
            currentUrl = nextUrl;
            continue;
          }
          break;
        }

        if (!response || !finalParsedUrl) {
          throw new Error('No HTTP response received.');
        }

        if (
          attempt < retries &&
          (response.status === 429 || response.status === 502 || response.status === 503 || response.status === 504)
        ) {
          throw new Error(`Transient HTTP ${response.status}`);
        }

        const ttfbMs = Date.now() - startTime;
        const headers: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });

        let body = '';
        let byteLength = 0;
        let truncated = false;

        if (includeBody && method === 'GET' && response.body) {
          const reader = response.body.getReader();
          const chunks: Uint8Array[] = [];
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
          const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
          body = combined.toString('utf8');
        }

        const totalMs = Date.now() - startTime;
        let ssl: Record<string, unknown> | null = null;
        if (inspectSsl && finalParsedUrl.protocol === 'https:') {
          const port = finalParsedUrl.port ? Number(finalParsedUrl.port) : 443;
          ssl = await inspectTlsCertificate(finalParsedUrl.hostname, port);
        }

        res.json({
          ok: true,
          url: initialUrl,
          finalUrl: finalParsedUrl.toString(),
          status: response.status,
          statusText: response.statusText || '',
          headers,
          redirectChain,
          body,
          byteLength: byteLength || Number(headers['content-length'] || 0),
          truncated,
          contentType: headers['content-type'] || '',
          timing: {
            dnsMs: null,
            connectMs: null,
            ttfbMs,
            totalMs,
          },
          ssl,
          source: 'demo-proxy',
        });
        return;
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
    }

    const msg =
      lastError instanceof Error
        ? lastError.name === 'AbortError'
          ? `Request timed out after ${timeoutMs}ms`
          : lastError.message
        : String(lastError);

    res.status(200).json({
      ok: false,
      url: initialUrl,
      finalUrl: initialUrl,
      status: 0,
      error: msg,
      headers: {},
      redirectChain: [],
      body: '',
      byteLength: 0,
      timing: { dnsMs: null, connectMs: null, ttfbMs: null, totalMs: null },
      ssl: null,
      source: 'demo-proxy',
    });
  });

  // DNS records lookup via Cloudflare DoH + Node dns fallback
  app.get('/api/dns', async (req, res) => {
    try {
      const domain = normalizeDomain(String(req.query.domain || ''));
      const types = ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA'];
      const records: Record<string, Array<{ name: string; type: string; ttl: number | null; data: string }>> = {};

      await Promise.all(
        types.map(async (type) => {
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 7000);
              try {
                const dohRes = await fetch(
                  `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`,
                  { headers: { Accept: 'application/dns-json' }, signal: controller.signal }
                );
                if (dohRes.ok) {
                  const json = (await dohRes.json()) as { Answer?: Array<{ name: string; TTL: number; data: string }> };
                  records[type] = (json.Answer || [])
                    .map((ans) => ({
                      name: ans.name,
                      type,
                      ttl: ans.TTL ?? null,
                      data: String(ans.data),
                    }))
                    .sort((a, b) => a.data.localeCompare(b.data) || a.name.localeCompare(b.name));
                  return;
                }
              } finally {
                clearTimeout(timer);
              }
            } catch {
              // retry once then fallback below
            }
          }
          try {
            if (type === 'A') {
              const r = await dns.resolve4(domain);
              records[type] = r.map((d) => ({ name: domain, type, ttl: null, data: d }));
            } else if (type === 'AAAA') {
              const r = await dns.resolve6(domain);
              records[type] = r.map((d) => ({ name: domain, type, ttl: null, data: d }));
            } else if (type === 'MX') {
              const r = await dns.resolveMx(domain);
              records[type] = r.map((m) => ({ name: domain, type, ttl: null, data: `${m.priority} ${m.exchange}` }));
            } else if (type === 'TXT') {
              const r = await dns.resolveTxt(domain);
              records[type] = r.map((parts) => ({ name: domain, type, ttl: null, data: parts.join('') }));
            } else if (type === 'NS') {
              const r = await dns.resolveNs(domain);
              records[type] = r.map((d) => ({ name: domain, type, ttl: null, data: d }));
            } else if (type === 'CNAME') {
              const r = await dns.resolveCname(domain);
              records[type] = r.map((d) => ({ name: domain, type, ttl: null, data: d }));
            } else if (type === 'SOA') {
              const r = await dns.resolveSoa(domain);
              records[type] = [{ name: domain, type, ttl: r.minttl ?? null, data: `${r.nsname} ${r.hostmaster}` }];
            }
            records[type] = (records[type] || []).sort((a, b) => a.data.localeCompare(b.data) || a.name.localeCompare(b.name));
          } catch {
            records[type] = [];
          }
        })
      );

      res.json({ ok: true, domain, records, provider: 'Cloudflare DNS-over-HTTPS' });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'DNS lookup failed.' });
    }
  });

  // Public RDAP domain registration info
  app.get('/api/rdap', async (req, res) => {
    try {
      const domain = normalizeDomain(String(req.query.domain || ''));
      let rdapRes: Response | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
          rdapRes = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
            headers: { Accept: 'application/rdap+json' },
            signal: controller.signal,
          });
          if (rdapRes.ok || (rdapRes.status >= 400 && rdapRes.status < 500 && rdapRes.status !== 429)) break;
        } catch (e) {
          lastErr = e;
        } finally {
          clearTimeout(timer);
        }
      }
      if (!rdapRes) throw lastErr || new Error('RDAP lookup unavailable.');

      if (!rdapRes.ok) {
        res.json({ ok: false, domain, error: `RDAP returned HTTP ${rdapRes.status}` });
        return;
      }

      const data = (await rdapRes.json()) as {
        events?: Array<{ eventAction?: string; eventDate?: string }>;
        nameservers?: Array<{ ldhName?: string }>;
        entities?: Array<{ roles?: string[]; vcardArray?: unknown[] }>;
        status?: string[];
      };

      const events = Array.isArray(data.events) ? data.events : [];
      const created = events.find((e) => e.eventAction === 'registration')?.eventDate || null;
      const expires = events.find((e) => e.eventAction === 'expiration')?.eventDate || null;
      const updated = events.find((e) => e.eventAction === 'last changed')?.eventDate || null;
      const nameservers = Array.isArray(data.nameservers)
        ? data.nameservers.map((n) => n.ldhName).filter((n): n is string => Boolean(n)).sort((a, b) => a.localeCompare(b))
        : [];
      const registrarEntity = Array.isArray(data.entities)
        ? data.entities.find((e) => Array.isArray(e.roles) && e.roles.includes('registrar'))
        : null;
      let registrar: string | null = null;
      const vcard = registrarEntity?.vcardArray?.[1];
      if (Array.isArray(vcard)) {
        const fnEntry = vcard.find((item) => Array.isArray(item) && item[0] === 'fn');
        if (Array.isArray(fnEntry) && typeof fnEntry[3] === 'string') {
          registrar = fnEntry[3];
        }
      }

      res.json({
        ok: true,
        domain,
        registrar,
        created,
        expires,
        updated,
        nameservers,
        status: Array.isArray(data.status) ? [...data.status].sort((a, b) => String(a).localeCompare(String(b))) : [],
        source: 'RDAP (rdap.org)',
      });
    } catch (err) {
      res.json({ ok: false, error: err instanceof Error ? err.message : 'RDAP lookup unavailable.' });
    }
  });

  // Download packaged standalone Chrome Extension ZIP
  app.get('/api/download-extension', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'public', 'website-analyser-pro-extension.zip'),
      path.resolve(process.cwd(), 'dist', 'website-analyser-pro-extension.zip'),
    ];
    const allowedRoots = [
      path.resolve(process.cwd(), 'public') + path.sep,
      path.resolve(process.cwd(), 'dist') + path.sep,
    ];
    const zipPath = candidates.find(
      (p, idx) => p.startsWith(allowedRoots[idx]) && fs.existsSync(p)
    );
    if (!zipPath) {
      res.status(404).json({ ok: false, error: 'Extension ZIP package is not built yet.' });
      return;
    }
    try {
      const buf = fs.readFileSync(zipPath);
      // Verify ZIP magic bytes (PK\x03\x04) so a corrupt/empty file is never served
      if (buf.length < 10_000 || buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
        res.status(500).json({ ok: false, error: 'Extension ZIP package appears incomplete or corrupted.' });
        return;
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="website-analyser-pro-extension.zip"');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('Accept-Ranges', 'none');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).end(buf);
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to read Extension ZIP package.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Website Analyser Pro server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
