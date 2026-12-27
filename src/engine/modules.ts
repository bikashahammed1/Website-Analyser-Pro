import type {
  AccessibilityData,
  DnsRecord,
  DnsResult,
  ExternalDomainSummary,
  DiscoveryFileResult,
  FetchResponse,
  HeadingNode,
  HostingSignals,
  ImageAuditItem,
  KeywordAnalysis,
  LinkAuditItem,
  LiveTabTelemetry,
  MetaTagEntry,
  MobileData,
  NgramEntry,
  OffPageSeoDetails,
  OnPageSeoDetails,
  PerformanceData,
  RdapResult,
  SchemaItem,
  SecurityData,
  SeoData,
  SocialProfileLink,
  TechDetection,
} from './types';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had', 'her', 'was',
  'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old',
  'see', 'two', 'way', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that',
  'with', 'this', 'from', 'have', 'they', 'will', 'your', 'more', 'when', 'what', 'were',
  'them', 'then', 'into', 'than', 'some', 'such', 'only', 'also', 'very', 'just', 'like',
  'over', 'each', 'about', 'after', 'which', 'their', 'there', 'would', 'could', 'other',
  'been', 'does', 'here', 'even', 'most', 'made', 'both', 'many', 'being', 'those',
]);

export function parseHtmlDocument(html: string): Document {
  return new DOMParser().parseFromString(html || '', 'text/html');
}

function safeResolveUrl(raw: string, base: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('javascript:') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:') || trimmed.startsWith('data:') || trimmed.startsWith('#')) {
      return null;
    }
    const resolved = new URL(trimmed, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    resolved.hash = '';
    return resolved.toString();
  } catch {
    return null;
  }
}

function extractVisibleText(doc: Document): string {
  const clone = doc.body ? (doc.body.cloneNode(true) as HTMLElement) : null;
  if (!clone) return '';
  clone.querySelectorAll('script, style, noscript, svg, template').forEach((el) => el.remove());
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return matches ? matches.length : 1;
}

function computeReadability(text: string): { score: number; label: string } {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  if (words.length < 15) {
    return { score: 0, label: 'Insufficient text' };
  }
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  const sentenceCount = Math.max(1, sentences.length);
  const syllables = words.reduce((acc, w) => acc + countSyllables(w), 0);
  const flesch = 206.835 - 1.015 * (words.length / sentenceCount) - 84.6 * (syllables / words.length);
  const score = Math.max(0, Math.min(100, Math.round(flesch)));
  let label = 'Fairly difficult';
  if (score >= 80) label = 'Very easy';
  else if (score >= 70) label = 'Easy';
  else if (score >= 60) label = 'Standard';
  else if (score >= 50) label = 'Moderately difficult';
  else if (score >= 30) label = 'Difficult';
  else label = 'Very difficult';
  return { score, label };
}

function detectIntentHint(keyword: string): string {
  const k = keyword.toLowerCase();
  if (/(buy|price|cost|cheap|discount|deal|order|shop|plan|pricing)/.test(k)) return 'Transactional';
  if (/(best|top|vs|compare|review|alternative)/.test(k)) return 'Commercial investigation';
  if (/(how|what|why|guide|tutorial|learn|tips|definition|examples)/.test(k)) return 'Informational';
  if (/(login|sign in|official|website|portal|download)/.test(k)) return 'Navigational';
  return 'Mixed / Informational';
}

export function analyzeSeoAndContent(
  doc: Document,
  res: FetchResponse,
  primaryKeyword: string,
  secondaryKeywordsRaw: string
): SeoData {
  const titleEl = doc.querySelector('title');
  const title = (titleEl?.textContent || '').replace(/\s+/g, ' ').trim();
  const metaDescEl = doc.querySelector('meta[name="description" i]');
  const metaDescription = (metaDescEl?.getAttribute('content') || '').trim();
  const canonicalEl = doc.querySelector('link[rel="canonical" i]');
  const canonical = canonicalEl?.getAttribute('href') ? safeResolveUrl(canonicalEl.getAttribute('href') || '', res.finalUrl) || (canonicalEl.getAttribute('href') || '').trim() : '';

  const metaRobots = (doc.querySelector('meta[name="robots" i]')?.getAttribute('content') || '').trim();
  const xRobotsTag = (res.headers['x-robots-tag'] || '').trim();
  const htmlLang = (doc.documentElement?.getAttribute('lang') || '').trim();
  const charsetEl = doc.querySelector('meta[charset]');
  const charset = charsetEl?.getAttribute('charset') || '';
  const viewport = (doc.querySelector('meta[name="viewport" i]')?.getAttribute('content') || '').trim();

  const faviconEl = doc.querySelector('link[rel~="icon" i], link[rel="shortcut icon" i]');
  const faviconHref = faviconEl?.getAttribute('href') || '';
  const favicon = faviconHref ? safeResolveUrl(faviconHref, res.finalUrl) || faviconHref : '';

  const h1s = Array.from(doc.querySelectorAll('h1'))
    .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const headings: HeadingNode[] = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6'))
    .map((el) => ({
      level: Number(el.tagName.slice(1)),
      text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
    }))
    .filter((h) => h.text.length > 0)
    .slice(0, 120);

  const openGraph: Record<string, string> = {};
  doc.querySelectorAll('meta[property^="og:" i]').forEach((el) => {
    const prop = (el.getAttribute('property') || '').toLowerCase();
    const content = (el.getAttribute('content') || '').trim();
    if (prop && content) openGraph[prop] = content;
  });

  const twitterCard: Record<string, string> = {};
  doc.querySelectorAll('meta[name^="twitter:" i]').forEach((el) => {
    const name = (el.getAttribute('name') || '').toLowerCase();
    const content = (el.getAttribute('content') || '').trim();
    if (name && content) twitterCard[name] = content;
  });

  const hreflang = Array.from(doc.querySelectorAll('link[rel="alternate" i][hreflang]')).map((el) => ({
    lang: el.getAttribute('hreflang') || '',
    href: el.getAttribute('href') || '',
  }));

  const breadcrumbsDetected =
    Boolean(doc.querySelector('[aria-label*="breadcrumb" i], nav.breadcrumb, .breadcrumb, .breadcrumbs')) ||
    res.body.toLowerCase().includes('breadcrumblist');

  const prevEl = doc.querySelector('link[rel="prev" i]');
  const nextEl = doc.querySelector('link[rel="next" i]');

  const visibleText = extractVisibleText(doc);
  const words = visibleText.split(/\s+/).filter((w) => w.length > 0);
  const wordCount = words.length;
  const paragraphCount = doc.querySelectorAll('p').length;
  const { score: readabilityScore, label: readabilityLabel } = computeReadability(visibleText);
  const htmlBytes = Math.max(1, res.byteLength || new TextEncoder().encode(res.body).byteLength);
  const textBytes = new TextEncoder().encode(visibleText).byteLength;
  const textToHtmlRatio = Number(((textBytes / htmlBytes) * 100).toFixed(1));

  // Top terms
  const freq = new Map<string, number>();
  for (const w of words) {
    const clean = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean.length < 3 || STOP_WORDS.has(clean) || /^\d+$/.test(clean)) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }
  const topTerms = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([term, count]) => ({ term, count }));

  // Keyword analysis
  const kwInputs: Array<{ kw: string; isPrimary: boolean }> = [];
  if (primaryKeyword.trim()) {
    kwInputs.push({ kw: primaryKeyword.trim(), isPrimary: true });
  }
  for (const s of secondaryKeywordsRaw.split(',')) {
    const clean = s.trim();
    if (clean && !kwInputs.some((x) => x.kw.toLowerCase() === clean.toLowerCase())) {
      kwInputs.push({ kw: clean, isPrimary: false });
    }
  }

  const lowerTitle = title.toLowerCase();
  const lowerDesc = metaDescription.toLowerCase();
  const lowerH1 = h1s.join(' ').toLowerCase();
  const lowerH2 = headings.filter((h) => h.level === 2).map((h) => h.text).join(' ').toLowerCase();
  const lowerText = visibleText.toLowerCase();
  const first100Lower = words.slice(0, 100).join(' ').toLowerCase();
  const altsLower = Array.from(doc.querySelectorAll('img[alt]')).map((i) => i.getAttribute('alt') || '').join(' ').toLowerCase();
  const anchorsLower = Array.from(doc.querySelectorAll('a[href]')).map((a) => a.textContent || '').join(' ').toLowerCase();
  let slugLower = '';
  try {
    slugLower = decodeURIComponent(new URL(res.finalUrl).pathname).replace(/[-_/]+/g, ' ').toLowerCase();
  } catch {
    slugLower = '';
  }

  const keywords: KeywordAnalysis[] = kwInputs.map(({ kw, isPrimary }) => {
    const needle = kw.toLowerCase();
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    const matches = lowerText.match(regex) || [];
    const occurrences = matches.length;
    const densityPercent = wordCount > 0 ? Number(((occurrences / wordCount) * 100).toFixed(2)) : 0;
    const inTitle = lowerTitle.includes(needle);
    const inUrl = slugLower.includes(needle);
    const inMetaDesc = lowerDesc.includes(needle);
    const inH1 = lowerH1.includes(needle);
    const inH2 = lowerH2.includes(needle);
    const inFirst100 = first100Lower.includes(needle);
    const inAlt = altsLower.includes(needle);
    const inAnchor = anchorsLower.includes(needle);
    const positions = [
      inTitle ? 'Title' : null,
      inUrl ? 'URL' : null,
      inMetaDesc ? 'Meta Desc' : null,
      inH1 ? 'H1' : null,
      inH2 ? 'H2' : null,
      inFirst100 ? 'First 100w' : null,
      inAlt ? 'ALT' : null,
      inAnchor ? 'Anchor' : null,
    ].filter(Boolean);
    return {
      keyword: kw,
      isPrimary,
      inTitle,
      inUrl,
      inMetaDesc,
      inH1,
      inH2,
      inFirst100,
      inAlt,
      inAnchor,
      occurrences,
      densityPercent,
      distribution: positions.length > 0 ? positions.join(', ') : occurrences > 0 ? 'Body only' : 'Not found',
      intentHint: detectIntentHint(kw),
    };
  });

  const combinedRobots = `${metaRobots} ${xRobotsTag}`.toLowerCase();
  const indexable = !combinedRobots.includes('noindex') && res.status >= 200 && res.status < 400;

  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(res.finalUrl);
  } catch {
    parsedUrl = null;
  }

  return {
    title,
    titleLength: title.length,
    metaDescription,
    metaDescriptionLength: metaDescription.length,
    h1s,
    headings,
    canonical,
    metaRobots,
    xRobotsTag,
    htmlLang,
    charset,
    viewport,
    favicon,
    openGraph,
    twitterCard,
    hreflang,
    breadcrumbsDetected,
    paginationLinks: {
      prev: prevEl?.getAttribute('href') || null,
      next: nextEl?.getAttribute('href') || null,
    },
    trailingSlashConsistent: true,
    hasUrlParams: Boolean(parsedUrl && parsedUrl.search.length > 1),
    indexable,
    wordCount,
    paragraphCount,
    readabilityScore,
    readabilityLabel,
    textToHtmlRatio,
    thinContent: wordCount > 0 && wordCount < 250,
    topTerms,
    keywords,
    robotsTxt: { found: false, status: 0, allowsRoot: null, sitemaps: [], contentPreview: '' },
    sitemapXml: { found: false, url: '', status: 0, urlCount: 0, sampleUrls: [] },
  };
}

export function analyzeStructuredData(doc: Document): SchemaItem[] {
  const items: SchemaItem[] = [];
  const seenTypes = new Map<string, number>();

  const recommendedProps: Record<string, string[]> = {
    Organization: ['name', 'url', 'logo'],
    LocalBusiness: ['name', 'address', 'telephone'],
    Article: ['headline', 'author', 'datePublished'],
    BlogPosting: ['headline', 'author', 'datePublished'],
    NewsArticle: ['headline', 'author', 'datePublished'],
    Product: ['name', 'image', 'offers'],
    BreadcrumbList: ['itemListElement'],
    FAQPage: ['mainEntity'],
    WebSite: ['name', 'url'],
    WebPage: ['name', 'url'],
  };

  doc.querySelectorAll('script[type="application/ld+json" i]').forEach((script) => {
    const raw = (script.textContent || '').trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const nodes: Array<Record<string, unknown>> = [];
      if (Array.isArray(parsed)) {
        for (const n of parsed) if (n && typeof n === 'object') nodes.push(n as Record<string, unknown>);
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj['@graph'])) {
          for (const g of obj['@graph']) if (g && typeof g === 'object') nodes.push(g as Record<string, unknown>);
        } else {
          nodes.push(obj);
        }
      }

      if (nodes.length === 0) {
        items.push({
          format: 'JSON-LD',
          type: 'Unknown',
          valid: true,
          raw,
          missingRecommended: [],
          warnings: ['Empty or unrecognized JSON-LD structure.'],
        });
      }

      for (const node of nodes) {
        const typeRaw = node['@type'];
        const type = Array.isArray(typeRaw) ? typeRaw.join(', ') : String(typeRaw || 'Unspecified');
        const reqList = recommendedProps[type] || [];
        const missingRecommended = reqList.filter((prop) => node[prop] === undefined || node[prop] === null || node[prop] === '');
        const warnings: string[] = [];
        if (!node['@context'] && !(parsed && typeof parsed === 'object' && '@context' in parsed)) {
          warnings.push('Missing @context property (expected https://schema.org).');
        }
        const count = (seenTypes.get(type) || 0) + 1;
        seenTypes.set(type, count);
        items.push({
          format: 'JSON-LD',
          type,
          valid: true,
          raw: JSON.stringify(node, null, 2),
          missingRecommended,
          warnings,
          duplicate: count > 1 && type !== 'Unspecified',
        });
      }
    } catch (err) {
      items.push({
        format: 'JSON-LD',
        type: 'Invalid JSON-LD',
        valid: false,
        raw,
        missingRecommended: [],
        warnings: [`JSON syntax error: ${err instanceof Error ? err.message : 'Unable to parse'}`],
      });
    }
  });

  // Microdata detection
  doc.querySelectorAll('[itemscope][itemtype]').forEach((el) => {
    const typeUrl = el.getAttribute('itemtype') || 'Microdata';
    const shortType = typeUrl.split('/').pop() || typeUrl;
    items.push({
      format: 'Microdata',
      type: shortType,
      valid: true,
      raw: `itemtype="${typeUrl}"`,
      missingRecommended: [],
      warnings: ['Microdata detected in HTML; property-level schema verification requires external validator.'],
    });
  });

  // RDFa detection
  doc.querySelectorAll('[vocab][typeof]').forEach((el) => {
    const typeName = el.getAttribute('typeof') || 'RDFa';
    items.push({
      format: 'RDFa',
      type: typeName,
      valid: true,
      raw: `typeof="${typeName}"`,
      missingRecommended: [],
      warnings: ['RDFa detected in HTML; full vocabulary validation requires external validator.'],
    });
  });

  return items;
}

export function analyzePerformance(
  doc: Document,
  res: FetchResponse,
  liveTelemetry: LiveTabTelemetry | null
): PerformanceData {
  const scripts = Array.from(doc.querySelectorAll('script[src]'));
  const renderBlockingScripts = Array.from(doc.querySelectorAll('head script[src]')).filter(
    (s) => !s.hasAttribute('defer') && !s.hasAttribute('async') && s.getAttribute('type') !== 'module'
  ).length;
  const stylesheetsCount = doc.querySelectorAll('link[rel="stylesheet" i]').length;
  const imgs = Array.from(doc.querySelectorAll('img'));
  const lazyImagesCount = imgs.filter((img) => img.getAttribute('loading')?.toLowerCase() === 'lazy').length;
  const modernImageFormatCount = imgs.filter((img) => {
    const src = (img.getAttribute('src') || '').toLowerCase();
    return /\.(webp|avif|svg)(\?|$)/.test(src);
  }).length;

  const fontsCount = Array.from(doc.querySelectorAll('link[rel="preload" i][as="font" i], link[href*="fonts.googleapis.com" i], link[href*="fonts.gstatic.com" i]')).length;

  const thirdPartySet = new Set<string>();
  let baseHost = '';
  try {
    baseHost = new URL(res.finalUrl).hostname.replace(/^www\./, '');
  } catch {
    baseHost = '';
  }
  const checkHost = (raw: string | null) => {
    if (!raw) return;
    const resolved = safeResolveUrl(raw, res.finalUrl);
    if (!resolved) return;
    try {
      const h = new URL(resolved).hostname.replace(/^www\./, '');
      if (h && baseHost && h !== baseHost && !h.endsWith(`.${baseHost}`)) {
        thirdPartySet.add(h);
      }
    } catch {
      // ignore
    }
  };
  scripts.forEach((s) => checkHost(s.getAttribute('src')));
  doc.querySelectorAll('link[rel="stylesheet" i]').forEach((l) => checkHost(l.getAttribute('href')));
  imgs.forEach((i) => checkHost(i.getAttribute('src')));

  const htmlBytes = res.byteLength || new TextEncoder().encode(res.body).byteLength;

  return {
    timing: liveTelemetry?.navigation
      ? {
          dnsMs: liveTelemetry.navigation.dnsMs,
          connectMs: liveTelemetry.navigation.connectMs,
          ttfbMs: liveTelemetry.navigation.ttfbMs,
          totalMs: liveTelemetry.navigation.loadEventMs || res.timing.totalMs,
        }
      : res.timing,
    htmlBytes,
    htmlKb: Number((htmlBytes / 1024).toFixed(1)),
    scriptsCount: scripts.length,
    renderBlockingScripts,
    stylesheetsCount,
    imagesCount: imgs.length,
    lazyImagesCount,
    modernImageFormatCount,
    fontsCount,
    thirdPartyHosts: Array.from(thirdPartySet).slice(0, 30),
    compression: res.headers['content-encoding'] || null,
    cacheControl: res.headers['cache-control'] || null,
    etag: res.headers['etag'] || null,
    keepAlive: res.headers['connection'] || null,
    httpVersionHint: res.headers['alt-svc']?.includes('h3') ? 'HTTP/3 advertised (Alt-Svc)' : null,
    liveTelemetry,
    dataKind: liveTelemetry ? 'lab-single-session' : 'http-probe-only',
  };
}

export function analyzeMobile(
  doc: Document,
  liveTelemetry: LiveTabTelemetry | null
): MobileData {
  const viewportContent = (doc.querySelector('meta[name="viewport" i]')?.getAttribute('content') || '').trim();
  const hasViewport = viewportContent.length > 0;
  const hasDeviceWidth = /width\s*=\s*device-width/i.test(viewportContent);
  const blocksZoom = /user-scalable\s*=\s*(no|0)/i.test(viewportContent) || /maximum-scale\s*=\s*1(\.0)?(\s|,|$)/i.test(viewportContent);
  const imgs = Array.from(doc.querySelectorAll('img'));
  const responsiveImagesCount = imgs.filter((img) => img.hasAttribute('srcset') || img.hasAttribute('sizes')).length;
  const hasAppleTouchIcon = Boolean(doc.querySelector('link[rel="apple-touch-icon" i]'));
  const inlineStylesText = Array.from(doc.querySelectorAll('style')).map((s) => s.textContent || '').join('\n');
  const mediaQueryHint = /@media\s*\(/i.test(inlineStylesText) || Boolean(doc.querySelector('picture source[media]'));

  return {
    hasViewport,
    viewportContent,
    hasDeviceWidth,
    blocksZoom,
    responsiveImagesCount,
    totalImagesCount: imgs.length,
    hasAppleTouchIcon,
    mediaQueryHint,
    liveOverflow: liveTelemetry ? liveTelemetry.mobile.horizontalOverflow : null,
    smallTouchTargets: liveTelemetry ? liveTelemetry.mobile.smallTouchTargets : null,
  };
}

export function analyzeSecurity(
  doc: Document,
  res: FetchResponse,
  httpRedirectsToHttps: boolean | null
): SecurityData {
  let isHttps = false;
  try {
    isHttps = new URL(res.finalUrl).protocol === 'https:';
  } catch {
    isHttps = res.finalUrl.startsWith('https://');
  }

  const mixedContentUrls: string[] = [];
  if (isHttps) {
    doc.querySelectorAll('img[src], script[src], link[href], iframe[src]').forEach((el) => {
      const attr = el.hasAttribute('src') ? el.getAttribute('src') : el.getAttribute('href');
      if (attr && /^http:\/\//i.test(attr.trim())) {
        mixedContentUrls.push(attr.trim());
      }
    });
  }

  const insecureFormActions: string[] = [];
  doc.querySelectorAll('form[action]').forEach((form) => {
    const action = (form.getAttribute('action') || '').trim();
    if (/^http:\/\//i.test(action)) insecureFormActions.push(action);
  });

  const setCookie = res.headers['set-cookie'] || '';
  const setCookiePresent = Boolean(setCookie);
  const setCookieFlags = setCookiePresent
    ? {
        secure: /;\s*secure/i.test(setCookie),
        httpOnly: /;\s*httponly/i.test(setCookie),
        sameSite: /;\s*samesite/i.test(setCookie),
      }
    : null;

  return {
    isHttps,
    httpRedirectsToHttps,
    ssl: res.ssl,
    sslSourceNote: res.ssl
      ? 'Inspected via TLS handshake in demo proxy'
      : isHttps
        ? 'Unavailable (browser fetch APIs do not expose raw TLS certificate chains inside Chrome extensions)'
        : 'Site does not use HTTPS',
    mixedContentUrls: Array.from(new Set(mixedContentUrls)).slice(0, 30),
    headers: {
      hsts: res.headers['strict-transport-security'] || null,
      csp: res.headers['content-security-policy'] || null,
      xFrameOptions: res.headers['x-frame-options'] || null,
      xContentTypeOptions: res.headers['x-content-type-options'] || null,
      referrerPolicy: res.headers['referrer-policy'] || null,
      permissionsPolicy: res.headers['permissions-policy'] || null,
      coop: res.headers['cross-origin-opener-policy'] || null,
      corp: res.headers['cross-origin-resource-policy'] || null,
    },
    setCookiePresent,
    setCookieFlags,
    insecureFormActions,
  };
}

export function detectTechnologies(doc: Document, res: FetchResponse): TechDetection[] {
  const results: TechDetection[] = [];
  const html = res.body || '';
  const htmlLower = html.toLowerCase();
  const generator = (doc.querySelector('meta[name="generator" i]')?.getAttribute('content') || '').toLowerCase();
  const headers = res.headers;
  const server = (headers['server'] || '').toLowerCase();
  const poweredBy = (headers['x-powered-by'] || '').toLowerCase();

  const push = (name: string, category: string, confidence: 'high' | 'medium' | 'low', evidence: string) => {
    if (!results.some((r) => r.name === name)) {
      results.push({ name, category, confidence, evidence });
    }
  };

  // CMS
  if (generator.includes('wordpress') || htmlLower.includes('/wp-content/') || htmlLower.includes('/wp-includes/')) {
    push('WordPress', 'CMS', 'high', generator.includes('wordpress') ? `meta generator: ${generator}` : 'Detected /wp-content/ or /wp-includes/ paths');
  }
  if (htmlLower.includes('cdn.shopify.com') || headers['x-shopify-stage'] || headers['x-shopid']) {
    push('Shopify', 'CMS / E-Commerce', 'high', headers['x-shopid'] ? 'x-shopid response header' : 'cdn.shopify.com assets');
  }
  if (generator.includes('wix') || htmlLower.includes('static.wixstatic.com')) {
    push('Wix', 'CMS', 'high', 'Wix generator tag or static.wixstatic.com assets');
  }
  if (generator.includes('webflow') || htmlLower.includes('data-wf-page')) {
    push('Webflow', 'CMS', 'high', 'data-wf-page attribute or Webflow generator');
  }
  if (generator.includes('drupal') || headers['x-drupal-cache'] || headers['x-generator']?.toLowerCase().includes('drupal')) {
    push('Drupal', 'CMS', 'high', 'Drupal generator or x-drupal-cache header');
  }
  if (generator.includes('joomla')) {
    push('Joomla', 'CMS', 'high', `meta generator: ${generator}`);
  }
  if (generator.includes('ghost') || htmlLower.includes('ghost-portal')) {
    push('Ghost', 'CMS', 'high', 'Ghost generator meta or portal script');
  }

  // JS Frameworks
  if (htmlLower.includes('__next_data__') || htmlLower.includes('/_next/static/') || poweredBy.includes('next.js')) {
    push('Next.js', 'JS Framework', 'high', htmlLower.includes('/_next/static/') ? '/_next/static/ assets' : '__NEXT_DATA__ marker');
  }
  if (htmlLower.includes('__nuxt__') || htmlLower.includes('/_nuxt/')) {
    push('Nuxt.js', 'JS Framework', 'high', '/_nuxt/ assets or __NUXT__ marker');
  }
  if (htmlLower.includes('data-reactroot') || htmlLower.includes('__react_devtools') || (doc.querySelector('#root') && htmlLower.includes('react'))) {
    push('React', 'JS Framework', htmlLower.includes('data-reactroot') ? 'high' : 'low', htmlLower.includes('data-reactroot') ? 'data-reactroot attribute' : 'React marker in HTML/root container');
  }
  if (htmlLower.includes('data-v-') || htmlLower.includes('__vue__')) {
    push('Vue.js', 'JS Framework', 'medium', 'data-v-* scoped attribute or __VUE__ marker');
  }
  if (htmlLower.includes('ng-version=') || doc.querySelector('app-root')) {
    push('Angular', 'JS Framework', 'high', 'ng-version attribute or <app-root>');
  }
  if (htmlLower.includes('astro-island') || generator.includes('astro')) {
    push('Astro', 'JS Framework', 'high', 'astro-island element or Astro generator');
  }
  if (htmlLower.includes('jquery') || /jquery[-.]\d/.test(htmlLower)) {
    push('jQuery', 'JS Library', 'medium', 'jQuery script reference');
  }

  // Web Server / Backend
  if (server.includes('cloudflare')) push('Cloudflare', 'CDN / Proxy', 'high', `server: ${headers['server']}`);
  else if (headers['cf-ray']) push('Cloudflare', 'CDN / Proxy', 'high', 'cf-ray response header');
  if (server.includes('nginx')) push('Nginx', 'Web Server', 'high', `server: ${headers['server']}`);
  if (server.includes('apache')) push('Apache', 'Web Server', 'high', `server: ${headers['server']}`);
  if (server.includes('litespeed')) push('LiteSpeed', 'Web Server', 'high', `server: ${headers['server']}`);
  if (headers['x-vercel-id'] || server.includes('vercel')) push('Vercel', 'Hosting / Edge', 'high', headers['x-vercel-id'] ? 'x-vercel-id header' : 'server: vercel');
  if (headers['x-nf-request-id'] || server.includes('netlify')) push('Netlify', 'Hosting / Edge', 'high', 'Netlify response header');
  if (headers['x-amz-cf-id'] || server.includes('cloudfront')) push('AWS CloudFront', 'CDN / Proxy', 'high', 'CloudFront response header');
  if (headers['x-fastly-request-id'] || headers['via']?.toLowerCase().includes('varnish')) push('Fastly / Varnish', 'CDN / Cache', 'high', 'Fastly or Varnish header');
  if (poweredBy.includes('php')) push('PHP', 'Backend', 'high', `x-powered-by: ${headers['x-powered-by']}`);
  if (poweredBy.includes('express')) push('Express.js', 'Backend', 'high', `x-powered-by: ${headers['x-powered-by']}`);
  if (poweredBy.includes('asp.net') || headers['x-aspnet-version']) push('ASP.NET', 'Backend', 'high', 'ASP.NET response header');

  // Analytics & Tag Managers
  if (htmlLower.includes('googletagmanager.com/gtm.js')) push('Google Tag Manager', 'Tag Manager', 'high', 'gtm.js script reference');
  if (htmlLower.includes('googletagmanager.com/gtag/js') || htmlLower.includes('google-analytics.com/analytics.js')) push('Google Analytics', 'Analytics', 'high', 'gtag.js / analytics.js reference');
  if (htmlLower.includes('connect.facebook.net') && htmlLower.includes('fbevents.js')) push('Meta Pixel', 'Analytics / Ads', 'high', 'fbevents.js script reference');
  if (htmlLower.includes('plausible.io/js')) push('Plausible Analytics', 'Analytics', 'high', 'plausible.io script');
  if (htmlLower.includes('static.hotjar.com')) push('Hotjar', 'Analytics', 'high', 'static.hotjar.com script');
  if (htmlLower.includes('clarity.ms/tag')) push('Microsoft Clarity', 'Analytics', 'high', 'clarity.ms script');

  // Ads & Payments
  if (htmlLower.includes('pagead2.googlesyndication.com')) push('Google AdSense', 'Advertising', 'high', 'googlesyndication.com script');
  if (htmlLower.includes('js.stripe.com')) push('Stripe', 'Payments', 'high', 'js.stripe.com reference');
  if (htmlLower.includes('paypal.com/sdk/js')) push('PayPal', 'Payments', 'high', 'paypal.com SDK script');

  // Fonts & CSS
  if (htmlLower.includes('fonts.googleapis.com') || htmlLower.includes('fonts.gstatic.com')) push('Google Fonts', 'Font Service', 'high', 'fonts.googleapis.com stylesheet');
  if (htmlLower.includes('use.typekit.net')) push('Adobe Fonts', 'Font Service', 'high', 'use.typekit.net reference');
  if (htmlLower.includes('cdn.jsdelivr.net/npm/bootstrap') || htmlLower.includes('bootstrap.min.css')) push('Bootstrap', 'CSS Framework', 'medium', 'Bootstrap stylesheet reference');
  if (htmlLower.includes('tailwindcss') || htmlLower.includes('cdn.tailwindcss.com')) push('Tailwind CSS', 'CSS Framework', 'medium', 'Tailwind CSS reference');

  return results;
}

export function inferHostingInfo(res: FetchResponse, dns: DnsResult, rdap: RdapResult): HostingSignals {
  const headers = res.headers;
  const server = headers['server'] || 'Unavailable';
  const poweredBy = headers['x-powered-by'] || 'Not exposed';
  const nsList = (dns.records?.NS || []).map((r) => r.data.toLowerCase());
  const ipAddresses = [
    ...(dns.records?.A || []).map((r) => r.data),
    ...(dns.records?.AAAA || []).map((r) => r.data),
  ];

  let cdn = 'Not detected';
  let hostingProvider = 'Unavailable (not exposed in headers)';
  let reverseProxy = 'Not detected';
  let dnsProvider = nsList.length > 0 ? nsList[0] : 'Unavailable';
  const notes: string[] = [];

  if (headers['cf-ray'] || server.toLowerCase().includes('cloudflare')) {
    cdn = 'Cloudflare';
    reverseProxy = 'Cloudflare Edge Proxy (inferred)';
    hostingProvider = 'Behind Cloudflare (origin host hidden)';
    notes.push('Origin hosting provider cannot be determined directly behind Cloudflare proxy.');
  } else if (headers['x-vercel-id'] || server.toLowerCase().includes('vercel')) {
    cdn = 'Vercel Edge Network';
    hostingProvider = 'Vercel (inferred from headers)';
  } else if (headers['x-nf-request-id'] || server.toLowerCase().includes('netlify')) {
    cdn = 'Netlify Edge CDN';
    hostingProvider = 'Netlify (inferred from headers)';
  } else if (headers['x-amz-cf-id']) {
    cdn = 'Amazon CloudFront';
    hostingProvider = 'AWS (inferred from CloudFront header)';
  } else if (headers['x-fastly-request-id']) {
    cdn = 'Fastly';
    reverseProxy = 'Fastly CDN (inferred)';
  } else if (headers['x-github-request-id']) {
    hostingProvider = 'GitHub Pages (inferred from header)';
    cdn = 'Fastly / GitHub CDN (inferred)';
  } else if (server.toLowerCase().includes('google') || server.toLowerCase().includes('gws') || server.toLowerCase().includes('gfe')) {
    hostingProvider = 'Google Infrastructure (inferred from server header)';
    cdn = 'Google Front End';
  }

  if (nsList.some((n) => n.includes('cloudflare'))) dnsProvider = 'Cloudflare DNS (inferred from NS)';
  else if (nsList.some((n) => n.includes('awsdns'))) dnsProvider = 'Amazon Route 53 (inferred from NS)';
  else if (nsList.some((n) => n.includes('googledomains') || n.includes('cloud-dns'))) dnsProvider = 'Google Cloud DNS (inferred from NS)';
  else if (nsList.some((n) => n.includes('azure-dns'))) dnsProvider = 'Azure DNS (inferred from NS)';
  else if (nsList.some((n) => n.includes('domaincontrol'))) dnsProvider = 'GoDaddy DNS (inferred from NS)';
  else if (nsList.some((n) => n.includes('namecheap') || n.includes('registrar-servers'))) dnsProvider = 'Namecheap DNS (inferred from NS)';
  else if (rdap.registrar) notes.push(`Registrar from RDAP: ${rdap.registrar}`);

  notes.push('Hosting and CDN signals are inferred from public HTTP headers and DNS nameservers — never guaranteed origin truth.');

  return {
    hostingProvider,
    webServer: server,
    cdn,
    reverseProxy,
    dnsProvider,
    serverTech: poweredBy,
    ipAddresses,
    notes,
  };
}

export function analyzeAccessibility(
  doc: Document,
  liveTelemetry: LiveTabTelemetry | null
): AccessibilityData {
  const imgs = Array.from(doc.querySelectorAll('img'));
  const imagesMissingAlt = imgs.filter((img) => !img.hasAttribute('alt')).length;
  const imagesEmptyAlt = imgs.filter((img) => img.hasAttribute('alt') && (img.getAttribute('alt') || '').trim() === '').length;

  const inputs = Array.from(doc.querySelectorAll('input:not([type="hidden"]), select, textarea'));
  const formInputsMissingLabel = liveTelemetry
    ? liveTelemetry.accessibility.missingLabels
    : inputs.filter((el) => {
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
        const id = el.getAttribute('id');
        if (id && doc.querySelector(`label[for="${id.replace(/"/g, '\\"')}"]`)) return false;
        if (el.closest('label')) return false;
        return true;
      }).length;

  const emptyButtons = Array.from(doc.querySelectorAll('button')).filter((btn) => {
    const text = (btn.textContent || '').trim();
    const label = btn.getAttribute('aria-label') || btn.getAttribute('title') || '';
    const imgAlt = btn.querySelector('img[alt]')?.getAttribute('alt') || '';
    return !text && !label && !imgAlt;
  }).length;

  const emptyLinks = Array.from(doc.querySelectorAll('a[href]')).filter((a) => {
    const text = (a.textContent || '').trim();
    const label = a.getAttribute('aria-label') || a.getAttribute('title') || '';
    const imgAlt = a.querySelector('img[alt]')?.getAttribute('alt') || '';
    return !text && !label && !imgAlt;
  }).length;

  const levels = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((el) => Number(el.tagName.slice(1)));
  let headingSkips = 0;
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] > levels[i - 1] + 1) headingSkips++;
  }

  const landmarks: string[] = [];
  if (doc.querySelector('header, [role="banner"]')) landmarks.push('header');
  if (doc.querySelector('nav, [role="navigation"]')) landmarks.push('nav');
  if (doc.querySelector('main, [role="main"]')) landmarks.push('main');
  if (doc.querySelector('footer, [role="contentinfo"]')) landmarks.push('footer');

  return {
    hasLang: Boolean((doc.documentElement?.getAttribute('lang') || '').trim()),
    hasTitle: Boolean((doc.querySelector('title')?.textContent || '').trim()),
    imagesTotal: imgs.length,
    imagesMissingAlt,
    imagesEmptyAlt,
    formInputsTotal: inputs.length,
    formInputsMissingLabel,
    emptyButtons,
    emptyLinks,
    headingSkips,
    landmarks,
    ariaElementsCount: doc.querySelectorAll('[aria-label], [aria-labelledby], [role]').length,
    bodyContrast: liveTelemetry ? liveTelemetry.accessibility.bodyContrast : null,
  };
}

function filenameToSuggestedAlt(src: string): string {
  try {
    const pathname = new URL(src).pathname;
    const base = pathname.split('/').pop() || '';
    const withoutExt = base.replace(/\.[a-z0-9]+$/i, '');
    const words = withoutExt.replace(/[-_]+/g, ' ').replace(/\b[a-f0-9]{8,}\b/gi, '').trim();
    if (words.length >= 3) {
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
  } catch {
    // ignore
  }
  return '[Describe this image clearly for accessibility & SEO]';
}

export function extractImagesAndLinks(doc: Document, pageUrl: string): {
  images: ImageAuditItem[];
  links: LinkAuditItem[];
} {
  let pageHost = '';
  try {
    pageHost = new URL(pageUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    pageHost = '';
  }

  const images: ImageAuditItem[] = Array.from(doc.querySelectorAll('img')).slice(0, 200).map((img) => {
    const rawSrc = img.getAttribute('src') || img.getAttribute('data-src') || '';
    const resolved = safeResolveUrl(rawSrc, pageUrl) || rawSrc;
    const altAttr = img.hasAttribute('alt') ? img.getAttribute('alt') : null;
    const extMatch = resolved.split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
    return {
      src: resolved,
      alt: altAttr,
      isEmptyAlt: altAttr !== null && altAttr.trim() === '',
      width: img.getAttribute('width'),
      height: img.getAttribute('height'),
      loading: img.getAttribute('loading'),
      format: extMatch ? extMatch[1].toUpperCase() : 'Unknown',
      hasSrcset: img.hasAttribute('srcset') || img.hasAttribute('sizes'),
      suggestedAlt: altAttr && altAttr.trim().length > 0 ? altAttr : filenameToSuggestedAlt(resolved),
    };
  });

  const seenLinks = new Set<string>();
  const links: LinkAuditItem[] = [];
  doc.querySelectorAll('a[href]').forEach((a) => {
    const resolved = safeResolveUrl(a.getAttribute('href') || '', pageUrl);
    if (!resolved) return;
    if (seenLinks.has(resolved)) return;
    seenLinks.add(resolved);
    let host = '';
    let hasParams = false;
    try {
      const u = new URL(resolved);
      host = u.hostname.replace(/^www\./, '').toLowerCase();
      hasParams = u.search.length > 1;
    } catch {
      return;
    }
    const text = (a.textContent || '').replace(/\s+/g, ' ').trim() || a.getAttribute('aria-label') || a.querySelector('img[alt]')?.getAttribute('alt') || '';
    links.push({
      url: resolved,
      text: text.slice(0, 120),
      isInternal: host === pageHost,
      rel: a.getAttribute('rel') || '',
      sourcePage: pageUrl,
      status: null,
      finalUrl: null,
      redirected: false,
      verdict: 'unchecked',
      hasParams,
    });
  });

  return { images, links };
}

function estimateTextPx(text: string, fontSize: number): number {
  let px = 0;
  for (const ch of text) {
    if ('ilIj!.,:;\'"|()[]'.includes(ch)) px += fontSize * 0.28;
    else if ('mwMW@%'.includes(ch)) px += fontSize * 0.85;
    else if (ch === ' ') px += fontSize * 0.27;
    else if (/[A-Z]/.test(ch)) px += fontSize * 0.65;
    else px += fontSize * 0.52;
  }
  return Math.round(px);
}

function extractNgrams(words: string[], n: number, limit = 10): NgramEntry[] {
  const cleaned = words
    .map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter((w) => w.length >= 2);
  if (cleaned.length < n) return [];
  const counts = new Map<string, number>();
  for (let i = 0; i <= cleaned.length - n; i++) {
    const slice = cleaned.slice(i, i + n);
    if (slice.every((t) => STOP_WORDS.has(t))) continue;
    if (slice.some((t) => /^\d+$/.test(t) || t.length < 2)) continue;
    const phrase = slice.join(' ');
    counts.set(phrase, (counts.get(phrase) || 0) + 1);
  }
  const totalWords = Math.max(1, words.length);
  return Array.from(counts.entries())
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([phrase, count]) => ({
      phrase,
      count,
      densityPercent: Number((((count * n) / totalWords) * 100).toFixed(2)),
    }));
}

export function analyzeOnPageSeoDetails(
  doc: Document,
  res: FetchResponse,
  seo: SeoData,
  links: LinkAuditItem[]
): OnPageSeoDetails {
  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(res.finalUrl);
  } catch {
    parsedUrl = null;
  }

  const pathname = parsedUrl?.pathname || '/';
  const pathSegments = pathname.split('/').filter(Boolean);
  const slug = pathSegments[pathSegments.length - 1] || '/';
  const hasUppercase = /[A-Z]/.test(pathname);
  const hasUnderscores = pathname.includes('_');
  const hasSpacesOrEncoded = /%20|\s/.test(pathname);
  const urlIssues: string[] = [];
  if (res.finalUrl.length > 100) urlIssues.push('URL exceeds 100 characters');
  if (pathSegments.length > 4) urlIssues.push('Deep path hierarchy (>4 levels)');
  if (hasUppercase) urlIssues.push('Contains uppercase letters in path');
  if (hasUnderscores) urlIssues.push('Uses underscores instead of hyphens');
  if (hasSpacesOrEncoded) urlIssues.push('Contains spaces / %20 encoding');
  if (seo.hasUrlParams) urlIssues.push('Contains query parameters');

  const rawCanonical = (doc.querySelector('link[rel="canonical" i]')?.getAttribute('href') || '').trim();
  let canonicalStatus: OnPageSeoDetails['urlAudit']['canonicalStatus'] = 'missing';
  if (rawCanonical) {
    if (!/^https?:\/\//i.test(rawCanonical)) {
      canonicalStatus = 'relative';
    } else if (seo.canonical.replace(/\/$/, '') === res.finalUrl.replace(/\/$/, '')) {
      canonicalStatus = 'self-referencing';
    } else {
      canonicalStatus = 'different';
    }
  }

  const breadcrumbPath = parsedUrl
    ? `${parsedUrl.hostname}${pathSegments.length ? ' › ' + pathSegments.slice(0, 3).join(' › ') : ''}`
    : res.finalUrl;

  const titlePxEstimate = estimateTextPx(seo.title, 20);
  const descPxEstimate = estimateTextPx(seo.metaDescription, 14);

  // Robots directives parsed
  const combinedRobots = `${seo.metaRobots} ${seo.xRobotsTag}`.toLowerCase();
  const maxImgMatch = combinedRobots.match(/max-image-preview\s*:\s*([a-z]+)/i);

  // Complete meta inventory
  const metaInventory: MetaTagEntry[] = [];
  doc.querySelectorAll('meta').forEach((el) => {
    const charset = el.getAttribute('charset');
    if (charset) {
      metaInventory.push({ attr: 'charset', key: 'charset', value: charset });
      return;
    }
    const name = el.getAttribute('name');
    const prop = el.getAttribute('property');
    const httpEquiv = el.getAttribute('http-equiv');
    const content = (el.getAttribute('content') || '').trim();
    if (name) metaInventory.push({ attr: 'name', key: name, value: content });
    else if (prop) metaInventory.push({ attr: 'property', key: prop, value: content });
    else if (httpEquiv) metaInventory.push({ attr: 'http-equiv', key: httpEquiv, value: content });
  });

  // Headings count
  const headingCounts = { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0 };
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => {
    const key = h.tagName.toLowerCase() as keyof typeof headingCounts;
    if (key in headingCounts) headingCounts[key]++;
  });

  // Content depth
  const visibleText = extractVisibleText(doc);
  const words = visibleText.split(/\s+/).filter(Boolean);
  const uniqueWords = new Set(words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean)).size;
  const sentences = visibleText.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  const sentenceCount = Math.max(words.length > 0 ? 1 : 0, sentences.length);
  const avgWordsPerSentence = sentenceCount > 0 ? Number((words.length / sentenceCount).toFixed(1)) : 0;
  const avgWordsPerParagraph = seo.paragraphCount > 0 ? Number((words.length / seo.paragraphCount).toFixed(1)) : 0;
  const readingTimeMinutes = Math.max(words.length > 0 ? 1 : 0, Math.round(words.length / 220));

  // Complete raw anchor inspection (includes duplicates & target="_blank")
  let pageHost = '';
  try {
    pageHost = (parsedUrl?.hostname || '').replace(/^www\./, '').toLowerCase();
  } catch {
    pageHost = '';
  }

  let totalRaw = 0;
  let internalRaw = 0;
  let externalRaw = 0;
  let dofollowRaw = 0;
  let nofollowRaw = 0;
  let sponsoredRaw = 0;
  let ugcRaw = 0;
  let targetBlankUnsafe = 0;
  let emptyAnchors = 0;
  let imageAnchors = 0;
  let genericAnchors = 0;
  const seenHrefCounts = new Map<string, number>();
  const anchorFreq = new Map<string, { count: number; isInternal: boolean }>();
  const internalPathFreq = new Map<string, number>();

  doc.querySelectorAll('a[href]').forEach((a) => {
    const resolved = safeResolveUrl(a.getAttribute('href') || '', res.finalUrl);
    if (!resolved) return;
    totalRaw++;
    seenHrefCounts.set(resolved, (seenHrefCounts.get(resolved) || 0) + 1);
    let isInternal = false;
    let lPath = '/';
    try {
      const u = new URL(resolved);
      isInternal = u.hostname.replace(/^www\./, '').toLowerCase() === pageHost;
      lPath = u.pathname || '/';
    } catch {
      return;
    }
    if (isInternal) {
      internalRaw++;
      internalPathFreq.set(lPath, (internalPathFreq.get(lPath) || 0) + 1);
    } else {
      externalRaw++;
    }

    const rel = (a.getAttribute('rel') || '').toLowerCase();
    const relTokens = rel.split(/\s+/).filter(Boolean);
    const isNf = relTokens.includes('nofollow');
    const isSp = relTokens.includes('sponsored');
    const isUgc = relTokens.includes('ugc');
    if (isNf) nofollowRaw++;
    if (isSp) sponsoredRaw++;
    if (isUgc) ugcRaw++;
    if (!isNf && !isSp && !isUgc) dofollowRaw++;

    if (a.getAttribute('target')?.toLowerCase() === '_blank' && !relTokens.includes('noopener') && !relTokens.includes('noreferrer')) {
      targetBlankUnsafe++;
    }

    const rawText = (a.textContent || '').replace(/\s+/g, ' ').trim();
    const hasImg = Boolean(a.querySelector('img'));
    const imgAlt = a.querySelector('img[alt]')?.getAttribute('alt') || '';
    const effectiveText = rawText || a.getAttribute('aria-label') || imgAlt || '';
    if (!effectiveText) emptyAnchors++;
    if (!rawText && hasImg) imageAnchors++;
    if (/^(click here|read more|learn more|here|more|link|view more|details)$/i.test(effectiveText)) {
      genericAnchors++;
    }
    if (effectiveText) {
      const k = effectiveText.slice(0, 60);
      const prev = anchorFreq.get(k);
      anchorFreq.set(k, { count: (prev?.count || 0) + 1, isInternal });
    }
  });

  const duplicateLinks = Array.from(seenHrefCounts.values()).filter((c) => c > 1).length;
  const topAnchors = Array.from(anchorFreq.entries())
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([text, data]) => ({ text, count: data.count, isInternal: data.isInternal }));
  const topInternalPaths = Array.from(internalPathFreq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([path, count]) => ({ path, count }));

  // E-E-A-T & Trust signals
  const allLinksTextAndHref = links.map((l) => `${l.text} ${l.url}`.toLowerCase()).join(' | ');
  const authorMeta =
    (doc.querySelector('meta[name="author" i]')?.getAttribute('content') || '').trim() ||
    (doc.querySelector('a[rel="author" i]')?.textContent || '').trim() ||
    (doc.querySelector('[itemprop="author" i]')?.textContent || '').replace(/\s+/g, ' ').trim() ||
    null;
  const publishedDate =
    (doc.querySelector('meta[property="article:published_time" i]')?.getAttribute('content') || '').trim() ||
    (doc.querySelector('time[datetime]')?.getAttribute('datetime') || '').trim() ||
    null;
  const modifiedDate =
    (doc.querySelector('meta[property="article:modified_time" i]')?.getAttribute('content') || '').trim() ||
    (doc.querySelector('meta[property="og:updated_time" i]')?.getAttribute('content') || '').trim() ||
    null;

  const hasContactLink = /\b(contact|support|get-in-touch|help)\b/.test(allLinksTextAndHref);
  const hasAboutLink = /\b(about|our-story|company|team|who-we-are)\b/.test(allLinksTextAndHref);
  const hasPrivacyLink = /\b(privacy|privacy-policy)\b/.test(allLinksTextAndHref);
  const hasTermsLink = /\b(terms|tos|terms-of-service|terms-and-conditions)\b/.test(allLinksTextAndHref);
  const hasEditorialOrDisclaimer = /\b(disclaimer|editorial|ethics|fact-check|corrections)\b/.test(allLinksTextAndHref);
  const hasCookiePolicyLink = /\b(cookie|cookies)\b/.test(allLinksTextAndHref);
  const hasEmailOrPhone = Boolean(doc.querySelector('a[href^="mailto:"], a[href^="tel:"]'));
  const hasAddressMarkup = Boolean(doc.querySelector('address')) || /postaladdress/i.test(res.body);
  const hasFaqHint = /\bfaq\b|frequently asked/i.test(visibleText) || /faqpage/i.test(res.body);
  const hasCopyrightNotice = /©|\bcopyright\b/i.test(doc.querySelector('footer')?.textContent || visibleText);

  const trustChecks = [
    Boolean(authorMeta),
    Boolean(publishedDate || modifiedDate),
    hasContactLink,
    hasAboutLink,
    hasPrivacyLink,
    hasTermsLink,
    hasEditorialOrDisclaimer,
    hasEmailOrPhone,
    hasAddressMarkup,
    hasCopyrightNotice,
  ];

  return {
    serp: {
      titlePxEstimate,
      titleTruncated: titlePxEstimate > 600,
      descPxEstimate,
      descTruncated: descPxEstimate > 920,
      breadcrumbPath,
    },
    urlAudit: {
      length: res.finalUrl.length,
      pathDepth: pathSegments.length,
      slug,
      isClean: urlIssues.length === 0,
      hasUppercase,
      hasUnderscores,
      hasSpacesOrEncoded,
      canonicalStatus,
      isHttps: parsedUrl?.protocol === 'https:',
      issues: urlIssues,
    },
    robotsDirectives: {
      noindex: combinedRobots.includes('noindex'),
      nofollow: combinedRobots.includes('nofollow'),
      noarchive: combinedRobots.includes('noarchive'),
      nosnippet: combinedRobots.includes('nosnippet'),
      noimageindex: combinedRobots.includes('noimageindex'),
      maxImagePreview: maxImgMatch ? maxImgMatch[1] : null,
    },
    metaInventory: metaInventory.slice(0, 80),
    headingCounts,
    contentDepth: {
      uniqueWords,
      sentenceCount,
      avgWordsPerSentence,
      avgWordsPerParagraph,
      readingTimeMinutes,
      listCount: doc.querySelectorAll('ul, ol').length,
      tableCount: doc.querySelectorAll('table').length,
      blockquoteCount: doc.querySelectorAll('blockquote').length,
      emphasisCount: doc.querySelectorAll('strong, b, em').length,
      iframeCount: doc.querySelectorAll('iframe').length,
      videoCount: doc.querySelectorAll('video').length,
      articleCount: doc.querySelectorAll('article, section').length,
    },
    ngrams: {
      bigrams: extractNgrams(words, 2, 10),
      trigrams: extractNgrams(words, 3, 10),
    },
    linkArchitecture: {
      total: totalRaw,
      internal: internalRaw,
      external: externalRaw,
      dofollow: dofollowRaw,
      nofollow: nofollowRaw,
      sponsored: sponsoredRaw,
      ugc: ugcRaw,
      targetBlankUnsafe,
      emptyAnchors,
      imageAnchors,
      genericAnchors,
      duplicateLinks,
      topAnchors,
      topInternalPaths,
    },
    eeat: {
      authorDetected: authorMeta,
      publishedDate,
      modifiedDate,
      hasContactLink,
      hasAboutLink,
      hasPrivacyLink,
      hasTermsLink,
      hasEditorialOrDisclaimer,
      hasCookiePolicyLink,
      hasEmailOrPhone,
      hasAddressMarkup,
      hasFaqHint,
      hasCopyrightNotice,
      scoreSignalsPresent: trustChecks.filter(Boolean).length,
      scoreSignalsTotal: trustChecks.length,
    },
  };
}

const SOCIAL_PATTERNS: Array<{ platform: string; test: RegExp }> = [
  { platform: 'Facebook', test: /(?:facebook\.com|fb\.com)\/(?!sharer|share\.php|dialog)/i },
  { platform: 'Instagram', test: /instagram\.com\/(?!p\/|reel\/)/i },
  { platform: 'LinkedIn', test: /linkedin\.com\/(?:in|company|school)\//i },
  { platform: 'X / Twitter', test: /(?:twitter\.com|x\.com)\/(?!intent\/|share|home)/i },
  { platform: 'YouTube', test: /youtube\.com\/(?:@|channel\/|c\/|user\/)/i },
  { platform: 'TikTok', test: /tiktok\.com\/@/i },
  { platform: 'Pinterest', test: /pinterest\.[a-z.]+\/(?!pin\/create)/i },
  { platform: 'GitHub', test: /github\.com\/[a-z0-9_-]+/i },
  { platform: 'Reddit', test: /reddit\.com\/(?:r|u|user)\//i },
  { platform: 'Discord', test: /discord\.(?:gg|com\/invite)\//i },
  { platform: 'Telegram', test: /t\.me\//i },
  { platform: 'WhatsApp', test: /(?:wa\.me\/|api\.whatsapp\.com\/)/i },
  { platform: 'Medium', test: /medium\.com\/@/i },
  { platform: 'Threads', test: /threads\.net\/@/i },
  { platform: 'Behance', test: /behance\.net\//i },
  { platform: 'Dribbble', test: /dribbble\.com\//i },
  { platform: 'Quora', test: /quora\.com\/profile\//i },
];

export function analyzeOffPageSeoDetails(params: {
  doc: Document;
  res: FetchResponse;
  domain: string;
  seo: SeoData;
  structuredData: SchemaItem[];
  dns: DnsResult;
  rdap: RdapResult;
  dmarcRecords: DnsRecord[];
  discoveryFiles: DiscoveryFileResult[];
}): OffPageSeoDetails {
  const { doc, res, domain, seo, structuredData, dns, rdap, dmarcRecords, discoveryFiles } = params;
  const pageHost = domain.replace(/^www\./, '').toLowerCase();

  // 1. Outbound link profile
  const domainMap = new Map<string, ExternalDomainSummary>();
  let totalExternalLinks = 0;
  let dofollowExternal = 0;
  let nofollowExternal = 0;
  let sponsoredExternal = 0;
  let ugcExternal = 0;
  let highTrustTldLinks = 0;
  let insecureHttpLinks = 0;

  const socialProfiles: SocialProfileLink[] = [];
  const seenSocial = new Set<string>();
  const addSocial = (url: string, source: SocialProfileLink['source']) => {
    const clean = url.trim();
    if (!/^https?:\/\//i.test(clean)) return;
    for (const sp of SOCIAL_PATTERNS) {
      if (sp.test.test(clean)) {
        const key = `${sp.platform}:${clean.replace(/\/$/, '').toLowerCase()}`;
        if (!seenSocial.has(key)) {
          seenSocial.add(key);
          socialProfiles.push({ platform: sp.platform, url: clean, source });
        }
        break;
      }
    }
  };

  doc.querySelectorAll('a[href]').forEach((a) => {
    const resolved = safeResolveUrl(a.getAttribute('href') || '', res.finalUrl);
    if (!resolved) return;
    let host = '';
    let isHttp = false;
    try {
      const u = new URL(resolved);
      host = u.hostname.replace(/^www\./, '').toLowerCase();
      isHttp = u.protocol === 'http:';
    } catch {
      return;
    }
    if (!host || host === pageHost || host.endsWith(`.${pageHost}`)) return;

    addSocial(resolved, 'link');

    totalExternalLinks++;
    const relTokens = (a.getAttribute('rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
    const isNf = relTokens.includes('nofollow');
    const isSp = relTokens.includes('sponsored');
    const isUgc = relTokens.includes('ugc');
    if (isNf) nofollowExternal++;
    if (isSp) sponsoredExternal++;
    if (isUgc) ugcExternal++;
    if (!isNf && !isSp && !isUgc) dofollowExternal++;
    if (isHttp) insecureHttpLinks++;
    const isHighTrust = /\.(gov|edu|mil|int|org)$/i.test(host);
    if (isHighTrust) highTrustTldLinks++;

    const anchorText = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const existing = domainMap.get(host) || {
      domain: host,
      count: 0,
      dofollowCount: 0,
      nofollowCount: 0,
      sponsoredCount: 0,
      ugcCount: 0,
      isHighTrustTld: isHighTrust,
      isInsecureHttp: false,
      sampleAnchor: anchorText,
    };
    existing.count++;
    if (isNf) existing.nofollowCount++;
    if (isSp) existing.sponsoredCount++;
    if (isUgc) existing.ugcCount++;
    if (!isNf && !isSp && !isUgc) existing.dofollowCount++;
    if (isHttp) existing.isInsecureHttp = true;
    if (!existing.sampleAnchor && anchorText) existing.sampleAnchor = anchorText;
    domainMap.set(host, existing);
  });

  // 2. JSON-LD sameAs & Twitter meta social profiles
  const sameAsUrls: string[] = [];
  for (const s of structuredData) {
    if (s.format !== 'JSON-LD' || !s.valid) continue;
    try {
      const obj = JSON.parse(s.raw) as Record<string, unknown>;
      const sameAs = obj.sameAs;
      if (typeof sameAs === 'string') {
        sameAsUrls.push(sameAs);
        addSocial(sameAs, 'schema');
      } else if (Array.isArray(sameAs)) {
        for (const u of sameAs) {
          if (typeof u === 'string') {
            sameAsUrls.push(u);
            addSocial(u, 'schema');
          }
        }
      }
    } catch {
      // ignore
    }
  }
  const twitterSite = seo.twitterCard['twitter:site'];
  if (twitterSite && twitterSite.startsWith('@')) {
    addSocial(`https://x.com/${twitterSite.slice(1)}`, 'meta');
  }

  // 3. rel="me" identity verification links
  const relMeLinks = Array.from(doc.querySelectorAll('a[rel~="me" i][href], link[rel~="me" i][href]'))
    .map((el) => safeResolveUrl(el.getAttribute('href') || '', res.finalUrl))
    .filter((u): u is string => Boolean(u));

  // 4. Search & ecosystem verification meta tags
  const verificationChecks = [
    { provider: 'Google Search Console', key: 'google-site-verification' },
    { provider: 'Bing Webmaster Tools', key: 'msvalidate.01' },
    { provider: 'Yandex Webmaster', key: 'yandex-verification' },
    { provider: 'Baidu Webmaster', key: 'baidu-site-verification' },
    { provider: 'Meta / Facebook Domain', key: 'facebook-domain-verification' },
    { provider: 'Pinterest Domain', key: 'p:domain_verify' },
    { provider: 'Ahrefs Verification', key: 'ahrefs-site-verification' },
    { provider: 'Norton Safe Web', key: 'norton-safeweb-site-verification' },
  ];
  const verifications = verificationChecks.map((v) => ({
    ...v,
    present: Boolean(doc.querySelector(`meta[name="${v.key}" i]`)),
  }));

  // 5. Feeds, OpenSearch, Manifest
  const feeds = Array.from(
    doc.querySelectorAll('link[rel="alternate" i][type*="rss" i], link[rel="alternate" i][type*="atom" i]')
  ).map((el) => ({
    type: (el.getAttribute('type') || '').includes('atom') ? 'Atom' : 'RSS',
    href: safeResolveUrl(el.getAttribute('href') || '', res.finalUrl) || (el.getAttribute('href') || ''),
    title: el.getAttribute('title') || 'Syndication Feed',
  }));
  const hasOpenSearch = Boolean(doc.querySelector('link[rel="search" i][type*="opensearch" i]'));
  const hasWebManifest = Boolean(doc.querySelector('link[rel="manifest" i]'));

  // Cross-domain canonical (syndication signal)
  let crossDomainCanonical: string | null = null;
  if (seo.canonical) {
    try {
      const cHost = new URL(seo.canonical).hostname.replace(/^www\./, '').toLowerCase();
      if (cHost && cHost !== pageHost && !cHost.endsWith(`.${pageHost}`)) {
        crossDomainCanonical = seo.canonical;
      }
    } catch {
      crossDomainCanonical = null;
    }
  }

  // 6. Email / Brand DNS trust
  const txtRecords = (dns.records?.TXT || []).map((r) => r.data);
  const spfRecord = txtRecords.find((t) => t.toLowerCase().includes('v=spf1')) || null;
  const dmarcRecord = dmarcRecords.map((r) => r.data).find((t) => t.toLowerCase().includes('v=dmarc1')) || null;
  const mxRecords = dns.records?.MX || [];
  const caaRecords = dns.records?.CAA || [];

  // 7. Domain age from real RDAP
  let domainAgeYears: number | null = null;
  let domainAgeLabel = 'Unavailable (RDAP date missing)';
  if (rdap.ok && rdap.created) {
    const createdMs = Date.parse(rdap.created);
    if (!Number.isNaN(createdMs)) {
      const diffDays = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));
      domainAgeYears = Number((diffDays / 365.25).toFixed(1));
      const yrs = Math.floor(diffDays / 365);
      const mos = Math.floor((diffDays % 365) / 30);
      domainAgeLabel = yrs > 0 ? `${yrs} yr${yrs > 1 ? 's' : ''} ${mos} mo` : `${mos} month${mos !== 1 ? 's' : ''}`;
    }
  }

  const hasOrganizationSchema = structuredData.some((s) =>
    /organization|localbusiness|corporation|person/i.test(s.type)
  );
  const hasReviewOrRatingSchema = structuredData.some((s) =>
    /review|aggregaterating/i.test(s.type) || /"aggregateRating"|"review"/i.test(s.raw)
  );

  // 8. Honest external metrics list & direct research launchers
  const encodedDomain = encodeURIComponent(pageHost);
  const encodedUrl = encodeURIComponent(res.finalUrl);

  return {
    outboundProfile: {
      totalExternalLinks,
      uniqueExternalDomains: domainMap.size,
      dofollowExternal,
      nofollowExternal,
      sponsoredExternal,
      ugcExternal,
      highTrustTldLinks,
      insecureHttpLinks,
      topExternalDomains: Array.from(domainMap.values())
        .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
        .slice(0, 30),
    },
    socialProfiles,
    sameAsUrls: Array.from(new Set(sameAsUrls)),
    relMeLinks: Array.from(new Set(relMeLinks)),
    verifications,
    feeds,
    hasOpenSearch,
    hasWebManifest,
    crossDomainCanonical,
    discoveryFiles,
    emailTrust: {
      hasMx: mxRecords.length > 0,
      mxCount: mxRecords.length,
      hasSpf: Boolean(spfRecord),
      spfRecord,
      hasDmarc: Boolean(dmarcRecord),
      dmarcRecord,
      hasCaa: caaRecords.length > 0,
    },
    domainAuthoritySignals: {
      domainAgeYears,
      domainAgeLabel,
      registrar: rdap.registrar || null,
      registrationStatuses: rdap.status || [],
      hasOrganizationSchema,
      hasReviewOrRatingSchema,
    },
    externalDataRequired: [
      {
        metric: 'Total Inbound Backlinks',
        status: 'Requires external data',
        reason: 'Requires a web-wide crawl index (Ahrefs, Semrush, Moz, Majestic, or Google Search Console).',
      },
      {
        metric: 'Referring Domains',
        status: 'Requires external data',
        reason: 'Third-party domains linking to this site cannot be enumerated by inspecting the target URL alone.',
      },
      {
        metric: 'Domain Authority / DR / AS',
        status: 'Requires external data',
        reason: 'Proprietary link-graph scores calculated by Moz, Ahrefs, or Semrush (optional OpenPageRank supported).',
      },
      {
        metric: 'Inbound Anchor Text Profile',
        status: 'Requires external data',
        reason: 'Requires backlink index records from external sites linking in.',
      },
      {
        metric: 'Organic Search Traffic & Keywords',
        status: 'Requires external data',
        reason: 'Requires search console telemetry or third-party clickstream/SERP databases.',
      },
      {
        metric: 'Brand Mentions & Citations',
        status: 'Requires external data',
        reason: 'Unlinked mentions across news, blogs, and forums require external web search monitoring.',
      },
      {
        metric: 'Social Shares & Followers',
        status: 'Requires external data',
        reason: 'Social networks restrict public share/follower counts to authenticated platform APIs.',
      },
      {
        metric: 'Spam Score / Toxic Links',
        status: 'Requires external data',
        reason: 'Requires external backlink quality auditing services.',
      },
    ],
    researchLinks: [
      { label: 'Google Index (site:)', category: 'Index', url: `https://www.google.com/search?q=site%3A${encodedDomain}` },
      { label: 'Google Brand Mentions', category: 'Index', url: `https://www.google.com/search?q=%22${encodedDomain}%22+-site%3A${encodedDomain}` },
      { label: 'Ahrefs Backlink Checker', category: 'Backlinks', url: `https://ahrefs.com/backlink-checker/?input=${encodedDomain}&mode=subdomains` },
      { label: 'Semrush Domain Overview', category: 'Authority', url: `https://www.semrush.com/analytics/overview/?q=${encodedDomain}` },
      { label: 'Moz Domain Analysis', category: 'Authority', url: `https://moz.com/domain-analysis/${encodedDomain}` },
      { label: 'Bing Site Explorer', category: 'Index', url: `https://www.bing.com/search?q=site%3A${encodedDomain}` },
      { label: 'Google Rich Results Test', category: 'Index', url: `https://search.google.com/test/rich-results?url=${encodedUrl}` },
      { label: 'PageSpeed Insights', category: 'Performance', url: `https://pagespeed.web.dev/analysis?url=${encodedUrl}` },
      { label: 'Wayback Machine History', category: 'Archive', url: `https://web.archive.org/web/*/${encodedDomain}` },
      { label: 'SSL Labs Server Test', category: 'Security', url: `https://www.ssllabs.com/ssltest/analyze.html?d=${encodedDomain}` },
    ],
  };
}
