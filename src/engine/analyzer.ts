import {
  analyzeAccessibility,
  analyzeMobile,
  analyzeOffPageSeoDetails,
  analyzeOnPageSeoDetails,
  analyzePerformance,
  analyzeSecurity,
  analyzeSeoAndContent,
  analyzeStructuredData,
  detectTechnologies,
  extractImagesAndLinks,
  inferHostingInfo,
  parseHtmlDocument,
} from './modules';
import { analyzeKeywordIntelligence } from './keywordIntelligence';
import {
  extractSocialAndBusinessesFromPages,
  mergeSocialBusinessReports,
  type PageExtractionInput,
} from './socialBusinessExtractor';
import { buildChecksAndScores } from './scoring';
import { fetchTargetUrl, getRuntimeMode, inspectActiveTab, lookupDns, lookupRdap } from './transport';
import type {
  AnalysisReport,
  AppSettings,
  CrawlPageSummary,
  DiscoveryFileResult,
  DnsResult,
  RdapResult,
  ScanProgress,
  SocialBusinessReport,
} from './types';

export interface ScanController {
  paused: boolean;
  cancelled: boolean;
}

export function normalizeTargetUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Please enter a website URL.');
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  parsed.hash = '';
  return parsed.toString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitIfPaused(controller: ScanController): Promise<void> {
  while (controller.paused && !controller.cancelled) {
    await sleep(200);
  }
}

function parseRobotsTxt(content: string): { allowsRoot: boolean; sitemaps: string[]; disallowPaths: string[] } {
  const lines = content.split(/\r?\n/);
  const sitemaps: string[] = [];
  const disallowPaths: string[] = [];
  let appliesToAll = false;
  let disallowsRoot = false;

  for (const raw of lines) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (key === 'sitemap' && /^https?:\/\//i.test(value)) {
      sitemaps.push(value);
    } else if (key === 'user-agent') {
      appliesToAll = value === '*';
    } else if (appliesToAll && key === 'disallow' && value) {
      disallowPaths.push(value);
      if (value === '/') disallowsRoot = true;
    }
  }
  return { allowsRoot: !disallowsRoot, sitemaps, disallowPaths };
}

function isDisallowedByRobots(urlStr: string, disallowPaths: string[]): boolean {
  if (!disallowPaths.length) return false;
  try {
    const pathname = new URL(urlStr).pathname;
    return disallowPaths.some((rule) => {
      if (rule === '/') return true;
      const prefix = rule.replace(/\*.*$/, '');
      return prefix.length > 0 && pathname.startsWith(prefix);
    });
  } catch {
    return false;
  }
}

function extractSitemapUrls(xml: string, limit = 100): string[] {
  const urls: string[] = [];
  const regex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(xml)) !== null && urls.length < limit) {
    if (/^https?:\/\//i.test(m[1])) {
      urls.push(m[1].trim());
    }
  }
  return urls;
}

export async function runWebsiteAnalysis(params: {
  url: string;
  scanMode: 'single' | 'crawl';
  settings: AppSettings;
  controller: ScanController;
  onProgress: (p: ScanProgress) => void;
}): Promise<AnalysisReport> {
  const { settings, scanMode, controller, onProgress } = params;
  const targetUrl = normalizeTargetUrl(params.url);
  const startTime = Date.now();

  let requestsCompleted = 0;
  let errorsCount = 0;
  let bytesTransferred = 0;

  const emit = (phase: string, currentUrl: string, pagesDone: number, pagesTotal: number, percent: number) => {
    onProgress({
      phase,
      pagesDone,
      pagesTotal,
      requestsCompleted,
      errorsCount,
      bytesTransferred,
      currentUrl,
      paused: controller.paused,
      cancelled: controller.cancelled,
      percent: Math.min(100, Math.max(0, Math.round(percent))),
    });
  };

  emit('Fetching homepage & headers', targetUrl, 0, 1, 10);

  const mainRes = await fetchTargetUrl({
    url: targetUrl,
    method: 'GET',
    timeoutMs: settings.crawl.timeoutMs,
    retries: settings.crawl.retries,
    includeBody: true,
    inspectSsl: true,
  });
  requestsCompleted++;
  bytesTransferred += mainRes.byteLength || 0;

  if (!mainRes.ok) {
    errorsCount++;
    throw new Error(mainRes.error || `Failed to fetch ${targetUrl}`);
  }
  if (controller.cancelled) throw new Error('Scan cancelled by user.');

  const finalParsed = new URL(mainRes.finalUrl);
  const origin = finalParsed.origin;
  const domain = finalParsed.hostname.replace(/^www\./, '').toLowerCase();

  // Check if HTTP redirects to HTTPS (active lightweight HEAD probe if not already observed)
  let httpRedirectsToHttps: boolean | null = null;
  if (finalParsed.protocol === 'https:') {
    if (mainRes.redirectChain.some((h) => h.url.startsWith('http://') && h.location.startsWith('https://'))) {
      httpRedirectsToHttps = true;
    } else {
      try {
        const probeHttp = await fetchTargetUrl({
          url: `http://${finalParsed.hostname}${finalParsed.pathname}`,
          method: 'HEAD',
          timeoutMs: 5000,
          retries: 1,
          includeBody: false,
        });
        requestsCompleted++;
        if (probeHttp.ok) {
          httpRedirectsToHttps = probeHttp.finalUrl.startsWith('https://') ||
            probeHttp.redirectChain.some((h) => h.location.startsWith('https://'));
        }
      } catch {
        httpRedirectsToHttps = null;
      }
    }
  }

  emit('Parsing HTML, SEO, schema & content', mainRes.finalUrl, 1, 1, 25);
  const doc = parseHtmlDocument(mainRes.body);
  const liveTelemetry = await inspectActiveTab(mainRes.finalUrl);

  const seo = analyzeSeoAndContent(
    doc,
    mainRes,
    settings.crawl.primaryKeyword,
    settings.crawl.secondaryKeywords
  );
  const structuredData = settings.enabledModules.structuredData ? analyzeStructuredData(doc) : [];
  const performance = analyzePerformance(doc, mainRes, liveTelemetry);
  const mobile = analyzeMobile(doc, liveTelemetry);
  const security = analyzeSecurity(doc, mainRes, httpRedirectsToHttps);
  const accessibility = analyzeAccessibility(doc, liveTelemetry);
  const technologies = settings.enabledModules.technologies ? detectTechnologies(doc, mainRes) : [];
  const { images, links } = extractImagesAndLinks(doc, mainRes.finalUrl);

  // Parallel DNS, DMARC, RDAP, robots.txt & off-page discovery trust files
  emit('Fetching DNS, DMARC, trust files & robots.txt', origin, 1, 1, 40);
  const discoveryPaths = ['/.well-known/security.txt', '/ads.txt', '/app-ads.txt', '/llms.txt', '/humans.txt'];
  const [dnsRes, dmarcRes, rdapRes, robotsRes, ...discoveryResponses] = await Promise.all([
    settings.enabledModules.dns
      ? lookupDns(domain)
      : Promise.resolve<DnsResult>({ ok: false, domain, records: {}, error: 'DNS module disabled in settings.' }),
    settings.enabledModules.dns
      ? lookupDns(`_dmarc.${domain}`)
      : Promise.resolve<DnsResult>({ ok: false, domain: `_dmarc.${domain}`, records: {} }),
    settings.enabledModules.rdap
      ? lookupRdap(domain)
      : Promise.resolve<RdapResult>({ ok: false, domain, error: 'RDAP module disabled in settings.' }),
    fetchTargetUrl({
      url: `${origin}/robots.txt`,
      method: 'GET',
      timeoutMs: Math.min(8000, settings.crawl.timeoutMs),
      retries: 1,
      includeBody: true,
    }),
    ...discoveryPaths.map((p) =>
      fetchTargetUrl({
        url: `${origin}${p}`,
        method: 'GET',
        timeoutMs: Math.min(5000, settings.crawl.timeoutMs),
        retries: 1,
        includeBody: true,
      }).catch(() => ({
        ok: false,
        url: `${origin}${p}`,
        finalUrl: `${origin}${p}`,
        status: 0,
        headers: {},
        redirectChain: [],
        body: '',
        byteLength: 0,
        contentType: '',
        timing: { dnsMs: null, connectMs: null, ttfbMs: null, totalMs: null },
        ssl: null,
        source: 'probe',
      }))
    ),
  ]);
  requestsCompleted += 1 + discoveryPaths.length;
  bytesTransferred += robotsRes.byteLength || 0;

  const discoveryFiles: DiscoveryFileResult[] = discoveryPaths.map((p, idx) => {
    const r = discoveryResponses[idx];
    const isHtmlErrorPage = (r.contentType || '').toLowerCase().includes('text/html') && r.body.toLowerCase().includes('<html');
    const validFound = r.ok && r.status >= 200 && r.status < 300 && r.body.trim().length > 0 && !isHtmlErrorPage;
    return {
      path: p,
      url: `${origin}${p}`,
      found: validFound,
      status: r.status || 0,
      preview: validFound ? r.body.slice(0, 400).trim() : '',
    };
  });

  if (robotsRes.ok && robotsRes.status >= 200 && robotsRes.status < 300 && robotsRes.body.length > 0) {
    const parsedRobots = parseRobotsTxt(robotsRes.body);
    seo.robotsTxt = {
      found: true,
      status: robotsRes.status,
      allowsRoot: parsedRobots.allowsRoot,
      sitemaps: parsedRobots.sitemaps,
      disallowPaths: parsedRobots.disallowPaths,
      contentPreview: robotsRes.body.slice(0, 1200),
    };
  } else {
    seo.robotsTxt = {
      found: false,
      status: robotsRes.status,
      allowsRoot: null,
      sitemaps: [],
      disallowPaths: [],
      contentPreview: '',
    };
  }

  // Sitemap discovery
  let sitemapUrls: string[] = [];
  if (settings.crawl.discoverSitemap) {
    const candidateSitemaps = Array.from(new Set([...seo.robotsTxt.sitemaps, `${origin}/sitemap.xml`]));
    for (const smUrl of candidateSitemaps.slice(0, 2)) {
      if (controller.cancelled) break;
      const smRes = await fetchTargetUrl({
        url: smUrl,
        method: 'GET',
        timeoutMs: Math.min(8000, settings.crawl.timeoutMs),
        retries: 1,
        includeBody: true,
      });
      requestsCompleted++;
      bytesTransferred += smRes.byteLength || 0;
      if (smRes.ok && smRes.status >= 200 && smRes.status < 300 && smRes.body.includes('<loc>')) {
        sitemapUrls = extractSitemapUrls(smRes.body, 80);
        seo.sitemapXml = {
          found: true,
          url: smUrl,
          status: smRes.status,
          urlCount: sitemapUrls.length,
          sampleUrls: sitemapUrls.slice(0, 15),
        };
        break;
      }
    }
  }

  // Crawl pages (Single mode records homepage only; Crawl mode traverses internal pages)
  const crawlPages: CrawlPageSummary[] = [
    {
      url: mainRes.finalUrl,
      depth: 0,
      status: mainRes.status,
      title: seo.title,
      titleLength: seo.titleLength,
      metaDescription: seo.metaDescription,
      metaDescriptionLength: seo.metaDescriptionLength,
      h1Count: seo.h1s.length,
      h1Text: seo.h1s[0] || '',
      canonical: seo.canonical,
      wordCount: seo.wordCount,
      imagesTotal: images.length,
      imagesMissingAlt: accessibility.imagesMissingAlt,
      internalLinksCount: links.filter((l) => l.isInternal).length,
      externalLinksCount: links.filter((l) => !l.isInternal).length,
      ttfbMs: performance.timing.ttfbMs,
      byteLength: mainRes.byteLength,
      indexable: seo.indexable,
      issues: [
        !seo.title ? 'Missing title' : '',
        !seo.metaDescription ? 'Missing meta description' : '',
        seo.h1s.length === 0 ? 'Missing H1' : seo.h1s.length > 1 ? 'Multiple H1s' : '',
        accessibility.imagesMissingAlt > 0 ? `${accessibility.imagesMissingAlt} missing ALT` : '',
      ].filter(Boolean),
    },
  ];

  let pagesFailed = 0;
  const discoveredInternal = new Set<string>([mainRes.finalUrl]);
  const extractionPages: PageExtractionInput[] = [
    {
      doc,
      pageUrl: mainRes.finalUrl,
      domain,
      structuredData,
      metaTwitterSite: seo.twitterCard['twitter:site'],
    },
  ];

  if (scanMode === 'crawl') {
    const includeRe = settings.crawl.includePattern.trim() ? new RegExp(settings.crawl.includePattern.trim(), 'i') : null;
    const excludeRe = settings.crawl.excludePattern.trim() ? new RegExp(settings.crawl.excludePattern.trim(), 'i') : null;

    const queue: Array<{ url: string; depth: number }> = [];
    const seedCandidates = [
      ...links.filter((l) => l.isInternal).map((l) => l.url),
      ...sitemapUrls,
    ];

    for (const u of seedCandidates) {
      if (discoveredInternal.has(u)) continue;
      try {
        const parsed = new URL(u);
        if (settings.crawl.sameDomainOnly && parsed.hostname.replace(/^www\./, '').toLowerCase() !== domain) continue;
        if (/\.(pdf|zip|png|jpe?g|webp|gif|svg|css|js|xml|json|mp4|mp3)$/i.test(parsed.pathname)) continue;
        if (includeRe && !includeRe.test(u)) continue;
        if (excludeRe && excludeRe.test(u)) continue;
        if (settings.crawl.respectRobots && isDisallowedByRobots(u, seo.robotsTxt.disallowPaths || [])) continue;
        discoveredInternal.add(u);
        queue.push({ url: u, depth: 1 });
      } catch {
        continue;
      }
    }

    const maxPages = Math.max(2, Math.min(50, settings.crawl.maxPages));
    const maxDepth = Math.max(1, Math.min(5, settings.crawl.maxDepth));
    const visited = new Set<string>([mainRes.finalUrl]);

    while (queue.length > 0 && crawlPages.length < maxPages && !controller.cancelled) {
      await waitIfPaused(controller);
      if (controller.cancelled) break;

      const next = queue.shift()!;
      if (visited.has(next.url) || next.depth > maxDepth) continue;
      visited.add(next.url);

      if (settings.crawl.delayMs > 0) await sleep(settings.crawl.delayMs);
      emit(
        `Crawling page ${crawlPages.length + 1} of ${Math.min(maxPages, crawlPages.length + queue.length + 1)}`,
        next.url,
        crawlPages.length,
        maxPages,
        45 + (crawlPages.length / maxPages) * 35
      );

      const pageRes = await fetchTargetUrl({
        url: next.url,
        method: 'GET',
        timeoutMs: settings.crawl.timeoutMs,
        retries: settings.crawl.retries,
        includeBody: true,
      });
      requestsCompleted++;
      bytesTransferred += pageRes.byteLength || 0;

      if (!pageRes.ok || pageRes.status >= 400) {
        pagesFailed++;
        errorsCount++;
        crawlPages.push({
          url: next.url,
          depth: next.depth,
          status: pageRes.status || 0,
          title: '',
          titleLength: 0,
          metaDescription: '',
          metaDescriptionLength: 0,
          h1Count: 0,
          h1Text: '',
          canonical: '',
          wordCount: 0,
          imagesTotal: 0,
          imagesMissingAlt: 0,
          internalLinksCount: 0,
          externalLinksCount: 0,
          ttfbMs: pageRes.timing.ttfbMs,
          byteLength: pageRes.byteLength,
          indexable: false,
          issues: [pageRes.ok ? `HTTP ${pageRes.status}` : pageRes.error || 'Fetch failed'],
          error: pageRes.error,
        });
        continue;
      }

      const contentType = (pageRes.contentType || '').toLowerCase();
      if (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml')) {
        continue;
      }

      const pDoc = parseHtmlDocument(pageRes.body);
      const pSeo = analyzeSeoAndContent(pDoc, pageRes, '', '');
      const pA11y = analyzeAccessibility(pDoc, null);
      const pSchema = settings.enabledModules.structuredData ? analyzeStructuredData(pDoc) : [];
      const { images: pImgs, links: pLinks } = extractImagesAndLinks(pDoc, pageRes.finalUrl);
      extractionPages.push({
        doc: pDoc,
        pageUrl: pageRes.finalUrl,
        domain,
        structuredData: pSchema,
        metaTwitterSite: pSeo.twitterCard['twitter:site'],
      });

      crawlPages.push({
        url: pageRes.finalUrl,
        depth: next.depth,
        status: pageRes.status,
        title: pSeo.title,
        titleLength: pSeo.titleLength,
        metaDescription: pSeo.metaDescription,
        metaDescriptionLength: pSeo.metaDescriptionLength,
        h1Count: pSeo.h1s.length,
        h1Text: pSeo.h1s[0] || '',
        canonical: pSeo.canonical,
        wordCount: pSeo.wordCount,
        imagesTotal: pImgs.length,
        imagesMissingAlt: pA11y.imagesMissingAlt,
        internalLinksCount: pLinks.filter((l) => l.isInternal).length,
        externalLinksCount: pLinks.filter((l) => !l.isInternal).length,
        ttfbMs: pageRes.timing.ttfbMs,
        byteLength: pageRes.byteLength,
        indexable: pSeo.indexable,
        issues: [
          !pSeo.title ? 'Missing title' : '',
          !pSeo.metaDescription ? 'Missing meta description' : '',
          pSeo.h1s.length === 0 ? 'Missing H1' : pSeo.h1s.length > 1 ? 'Multiple H1s' : '',
          pA11y.imagesMissingAlt > 0 ? `${pA11y.imagesMissingAlt} missing ALT` : '',
        ].filter(Boolean),
      });

      if (next.depth < maxDepth) {
        for (const pl of pLinks) {
          if (!pl.isInternal || discoveredInternal.has(pl.url)) continue;
          if (/\.(pdf|zip|png|jpe?g|webp|gif|svg|css|js|xml|json)$/i.test(pl.url)) continue;
          if (includeRe && !includeRe.test(pl.url)) continue;
          if (excludeRe && excludeRe.test(pl.url)) continue;
          discoveredInternal.add(pl.url);
          queue.push({ url: pl.url, depth: next.depth + 1 });
        }
      }
    }
  } else if (!controller.cancelled) {
    // In single-URL mode, deterministically probe up to 4 unique directory/listing/contact pages for richer contact & business info
    const seenContactKeys = new Set<string>([mainRes.finalUrl.replace(/\/$/, '').toLowerCase()]);
    const contactLikeLinks = links
      .filter((l) => l.isInternal)
      .filter((l) => /\/(directory|directories|listings?|businesses|business|companies|company|members?|partners?|sponsors?|vendors?|merchants?|clients?|suppliers?|yellow-?pages|contact|about)(\/|$|\?)/i.test(l.url))
      .filter((l) => !(settings.crawl.respectRobots && isDisallowedByRobots(l.url, seo.robotsTxt.disallowPaths || [])))
      .filter((l) => {
        const key = l.url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
        if (seenContactKeys.has(key)) return false;
        seenContactKeys.add(key);
        return true;
      })
      .sort((a, b) => a.url.localeCompare(b.url))
      .slice(0, 4);

    if (contactLikeLinks.length > 0) {
      emit('Checking directory, listing & contact pages', contactLikeLinks[0].url, 1, 1, 78);
      const extraResponses = await Promise.all(
        contactLikeLinks.map((cl) =>
          fetchTargetUrl({
            url: cl.url,
            method: 'GET',
            timeoutMs: Math.min(8000, settings.crawl.timeoutMs),
            retries: 1,
            includeBody: true,
          }).catch(() => null)
        )
      );
      for (const extraRes of extraResponses) {
        if (!extraRes || !extraRes.ok || extraRes.status >= 400) continue;
        requestsCompleted++;
        bytesTransferred += extraRes.byteLength || 0;
        const ct = (extraRes.contentType || '').toLowerCase();
        if (ct && !ct.includes('text/html') && !ct.includes('xhtml')) continue;
        const eDoc = parseHtmlDocument(extraRes.body);
        const eSchema = settings.enabledModules.structuredData ? analyzeStructuredData(eDoc) : [];
        extractionPages.push({
          doc: eDoc,
          pageUrl: extraRes.finalUrl,
          domain,
          structuredData: eSchema,
        });
      }
    }
  }

  // Duplicate title/description/canonical detection across crawl pages
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();
  const canonicalConflicts: Array<{ url: string; canonical: string }> = [];

  for (const cp of crawlPages) {
    if (cp.title) {
      titleMap.set(cp.title, [...(titleMap.get(cp.title) || []), cp.url]);
    }
    if (cp.metaDescription) {
      descMap.set(cp.metaDescription, [...(descMap.get(cp.metaDescription) || []), cp.url]);
    }
    if (cp.canonical && cp.canonical !== cp.url && cp.canonical.replace(/\/$/, '') !== cp.url.replace(/\/$/, '')) {
      canonicalConflicts.push({ url: cp.url, canonical: cp.canonical });
    }
  }

  const duplicateTitles = Array.from(titleMap.entries())
    .filter(([, urls]) => urls.length > 1)
    .map(([value, urls]) => ({ value, urls }));
  const duplicateDescriptions = Array.from(descMap.entries())
    .filter(([, urls]) => urls.length > 1)
    .map(([value, urls]) => ({ value, urls }));

  // Check broken links (rate-limited sample)
  if (settings.enabledModules.brokenLinks && !controller.cancelled) {
    const toCheck = links.slice(0, Math.max(0, Math.min(40, settings.crawl.checkLinksLimit)));
    for (let i = 0; i < toCheck.length; i++) {
      await waitIfPaused(controller);
      if (controller.cancelled) break;
      const item = toCheck[i];
      emit(`Checking link ${i + 1} of ${toCheck.length}`, item.url, crawlPages.length, crawlPages.length, 82 + (i / Math.max(1, toCheck.length)) * 15);
      const checkRes = await fetchTargetUrl({
        url: item.url,
        method: 'HEAD',
        timeoutMs: Math.min(7000, settings.crawl.timeoutMs),
        retries: 1,
        includeBody: false,
      });
      requestsCompleted++;
      if (!checkRes.ok) {
        const msg = checkRes.error || '';
        if (msg.toLowerCase().includes('timed out')) {
          item.verdict = 'timeout';
        } else {
          item.verdict = 'unverified';
        }
        item.error = msg;
      } else {
        item.status = checkRes.status;
        item.finalUrl = checkRes.finalUrl;
        item.redirected = checkRes.redirectChain.length > 0 || checkRes.finalUrl !== item.url;
        if (checkRes.status === 405 || checkRes.status === 403 || checkRes.status === 0) {
          item.verdict = 'unverified';
          item.error = checkRes.status === 405 ? 'HEAD rejected (405)' : checkRes.status === 403 ? 'Access restricted (403)' : 'Unverified';
        } else if (checkRes.status >= 400) {
          item.verdict = 'broken';
          errorsCount++;
        } else if (item.redirected) {
          item.verdict = 'redirect';
        } else {
          item.verdict = 'ok';
        }
      }
    }
  }

  // Trailing slash consistency & descriptive anchor text checks
  const internalUrls = links.filter((l) => l.isInternal).map((l) => {
    try {
      return new URL(l.url).pathname;
    } catch {
      return '';
    }
  }).filter((p) => p && p !== '/');
  const withSlash = internalUrls.filter((p) => p.endsWith('/')).length;
  const withoutSlash = internalUrls.filter((p) => !p.endsWith('/')).length;
  seo.trailingSlashConsistent = !(withSlash > 0 && withoutSlash > 0);
  seo.genericAnchorsCount = links.filter((l) =>
    /^(click here|read more|learn more|here|more|link|view more|details)$/i.test(l.text.trim())
  ).length;

  emit('Running On-Page & Off-Page SEO analysis', mainRes.finalUrl, crawlPages.length, crawlPages.length, 96);
  await sleep(0);
  const onPage = analyzeOnPageSeoDetails(doc, mainRes, seo, links);
  const offPage = analyzeOffPageSeoDetails({
    doc,
    res: mainRes,
    domain,
    seo,
    structuredData,
    dns: dnsRes,
    rdap: rdapRes,
    dmarcRecords: dmarcRes.records?.TXT || [],
    discoveryFiles,
  });

  emit('Scoring keywords & AI Search readiness', mainRes.finalUrl, crawlPages.length, crawlPages.length, 97);
  await sleep(0);
  const keywordIntelligence = analyzeKeywordIntelligence({
    doc,
    res: mainRes,
    seo,
    onPage,
    offPage,
    structuredData,
    discoveryFiles,
    robotsFullText: robotsRes.ok && robotsRes.status >= 200 && robotsRes.status < 300 ? robotsRes.body : '',
  });

  emit('Extracting social links & promoted businesses', mainRes.finalUrl, crawlPages.length, crawlPages.length, 98);
  await sleep(0);
  const socialAndBusinesses = extractSocialAndBusinessesFromPages(extractionPages);

  emit('Building scores & action plan', mainRes.finalUrl, crawlPages.length, crawlPages.length, 99);
  await sleep(0);
  const hosting = inferHostingInfo(mainRes, dnsRes, rdapRes);
  const { checks, scores, actions, generatedCode } = buildChecksAndScores({
    finalUrl: mainRes.finalUrl,
    domain,
    statusCode: mainRes.status,
    redirectChainCount: mainRes.redirectChain.length,
    seo,
    onPage,
    offPage,
    structuredData,
    performance,
    mobile,
    security,
    accessibility,
    links,
    images,
    duplicateTitlesCount: duplicateTitles.length,
    duplicateDescriptionsCount: duplicateDescriptions.length,
    canonicalConflictsCount: canonicalConflicts.length,
  });

  emit('Finalizing report', mainRes.finalUrl, crawlPages.length, crawlPages.length, 100);

  return {
    id: `wa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: domain,
    createdAt: new Date().toISOString(),
    runtimeMode: getRuntimeMode(),
    scanMode,
    targetUrl,
    finalUrl: mainRes.finalUrl,
    domain,
    protocol: finalParsed.protocol.replace(':', '').toUpperCase(),
    statusCode: mainRes.status,
    redirectChain: mainRes.redirectChain,
    responseHeaders: mainRes.headers,
    scores,
    checks,
    actions,
    seo,
    onPage,
    offPage,
    keywordIntelligence,
    socialAndBusinesses,
    structuredData,
    performance,
    mobile,
    security,
    accessibility,
    dns: dnsRes,
    rdap: rdapRes,
    hosting,
    technologies,
    images,
    links,
    crawlPages,
    crawlStats: {
      pagesAnalyzed: crawlPages.length,
      pagesFailed,
      requestsCompleted,
      bytesTransferred,
      durationMs: Date.now() - startTime,
      duplicateTitles,
      duplicateDescriptions,
      canonicalConflicts,
      orphanCandidates: seo.sitemapXml.sampleUrls.filter(
        (u) => !crawlPages.some((cp) => cp.url.replace(/\/$/, '') === u.replace(/\/$/, '')) && !links.some((l) => l.url.replace(/\/$/, '') === u.replace(/\/$/, ''))
      ),
    },
    generatedCode,
    competitors: [],
    scoringMethodology:
      'Each category score (0–100) is calculated strictly from weighted real checks that returned a measurable result. Pass = 100%, Warning = 55%, Fail = 0%. Unavailable or API-required checks are excluded from the denominator and are never penalized as failures.',
    limitations: [
      'Traffic volume, organic rankings, domain authority, and backlink counts require third-party search index APIs and are never fabricated.',
      'Single-session timing figures represent lab measurements, not real-world CrUX Core Web Vitals field data.',
      'Raw TLS certificate chains cannot be read via standard fetch() inside Chrome extensions; expiry is only shown when inspected over a TLS socket.',
      'Pages protected by login walls, CAPTCHAs, or bot challenges may return HTTP 403/unverified statuses.',
    ],
  };
}

export interface DeepDirectoryProgress {
  pagesScanned: number;
  maxPages: number;
  businessesFound: number;
  currentUrl: string;
  queueRemaining: number;
}

/**
 * Crawls a directory/listing URL and follows discovered pagination & directory category links,
 * merging newly discovered businesses, phones, emails, addresses, and social links into the live report.
 */
export async function runDeepDirectoryScan(params: {
  startUrl: string;
  maxPages: number;
  settings: AppSettings;
  existing: SocialBusinessReport;
  controller: ScanController;
  onUpdate: (merged: SocialBusinessReport, progress: DeepDirectoryProgress) => void;
}): Promise<SocialBusinessReport> {
  const { maxPages, settings, controller, onUpdate } = params;
  const startUrl = normalizeTargetUrl(params.startUrl);
  const startHost = new URL(startUrl).hostname.replace(/^www\./, '').toLowerCase();

  let merged: SocialBusinessReport = params.existing;
  const visited = new Set<string>();
  const queue: string[] = [startUrl];

  // Seed queue with already-discovered pagination & directory candidate URLs on the same domain
  const seeds = [
    ...(merged.paginationUrls || []),
    ...(merged.directoryCandidateUrls || []),
  ];
  for (const s of seeds) {
    try {
      const h = new URL(s).hostname.replace(/^www\./, '').toLowerCase();
      if ((h === startHost || h.endsWith(`.${startHost}`)) && !queue.includes(s)) {
        queue.push(s);
      }
    } catch {
      // ignore invalid url
    }
  }

  let pagesScanned = 0;
  const safeMax = Math.max(1, Math.min(100, Math.round(maxPages)));

  while (queue.length > 0 && pagesScanned < safeMax && !controller.cancelled) {
    await waitIfPaused(controller);
    if (controller.cancelled) break;

    const url = queue.shift()!;
    const normKey = url.replace(/\/$/, '').toLowerCase();
    if (visited.has(normKey)) continue;
    visited.add(normKey);

    onUpdate(merged, {
      pagesScanned,
      maxPages: safeMax,
      businessesFound: merged.promotedBusinesses.length,
      currentUrl: url,
      queueRemaining: queue.length,
    });

    const res = await fetchTargetUrl({
      url,
      method: 'GET',
      timeoutMs: Math.min(15000, Math.max(8000, settings.crawl.timeoutMs)),
      retries: 1,
      includeBody: true,
    }).catch(() => null);

    pagesScanned++;
    if (!res || !res.ok || res.status >= 400 || !res.body) {
      continue;
    }

    const ct = (res.contentType || '').toLowerCase();
    if (ct && !ct.includes('text/html') && !ct.includes('xhtml')) {
      continue;
    }

    const doc = parseHtmlDocument(res.body);
    const schema = analyzeStructuredData(doc);
    const pageDomain = new URL(res.finalUrl).hostname.replace(/^www\./, '').toLowerCase();
    const pageReport = extractSocialAndBusinessesFromPages([
      {
        doc,
        pageUrl: res.finalUrl,
        domain: pageDomain,
        structuredData: schema,
      },
    ]);

    merged = mergeSocialBusinessReports(merged, pageReport);

    // Enqueue newly discovered pagination URLs FIRST (breadth-first on listings), then directory links
    const nextCandidates = [
      ...(pageReport.paginationUrls || []),
      ...(pageReport.directoryCandidateUrls || []),
    ];
    for (const next of nextCandidates) {
      const k = next.replace(/\/$/, '').toLowerCase();
      if (visited.has(k) || queue.includes(next)) continue;
      try {
        const h = new URL(next).hostname.replace(/^www\./, '').toLowerCase();
        if (h === startHost || h.endsWith(`.${startHost}`)) {
          queue.push(next);
        }
      } catch {
        // ignore
      }
      if (queue.length > 300) break;
    }

    onUpdate(merged, {
      pagesScanned,
      maxPages: safeMax,
      businessesFound: merged.promotedBusinesses.length,
      currentUrl: res.finalUrl,
      queueRemaining: queue.length,
    });

    if (settings.crawl.delayMs > 0) {
      await sleep(Math.min(1000, settings.crawl.delayMs));
    }
  }

  return merged;
}

