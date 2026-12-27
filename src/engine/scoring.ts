import type {
  AccessibilityData,
  ActionItem,
  AuditCheck,
  CategoryScore,
  ImageAuditItem,
  LinkAuditItem,
  MobileData,
  OffPageSeoDetails,
  OnPageSeoDetails,
  PerformanceData,
  SchemaItem,
  SecurityData,
  SeoData,
} from './types';

function computeCategoryScore(
  id: CategoryScore['id'],
  label: string,
  checks: AuditCheck[]
): CategoryScore {
  let passed = 0;
  let warnings = 0;
  let failed = 0;
  let unavailable = 0;
  let earned = 0;
  let possible = 0;

  for (const c of checks) {
    const w = c.weight ?? 1;
    if (c.status === 'unavailable') {
      unavailable++;
      continue; // Never penalize unavailable checks!
    }
    possible += w;
    if (c.status === 'pass') {
      passed++;
      earned += w;
    } else if (c.status === 'warning') {
      warnings++;
      earned += w * 0.55;
    } else {
      failed++;
    }
  }

  return {
    id,
    label,
    score: possible > 0 ? Math.round((earned / possible) * 100) : null,
    passed,
    warnings,
    failed,
    unavailable,
  };
}

export function buildChecksAndScores(input: {
  finalUrl: string;
  domain: string;
  statusCode: number;
  redirectChainCount: number;
  seo: SeoData;
  onPage?: OnPageSeoDetails;
  offPage?: OffPageSeoDetails;
  structuredData: SchemaItem[];
  performance: PerformanceData;
  mobile: MobileData;
  security: SecurityData;
  accessibility: AccessibilityData;
  links: LinkAuditItem[];
  images?: ImageAuditItem[];
  duplicateTitlesCount?: number;
  duplicateDescriptionsCount?: number;
  canonicalConflictsCount?: number;
}): {
  checks: AuditCheck[];
  scores: Record<CategoryScore['id'], CategoryScore>;
  actions: ActionItem[];
  generatedCode: {
    titleTag: string;
    metaDescriptionTag: string;
    canonicalTag: string;
    robotsTag: string;
    openGraphTags: string;
    twitterCardTags: string;
    viewportTag: string;
    htmlLangTag: string;
    imageAltSnippets: string;
    organizationSchema: string;
    localBusinessSchema: string;
    articleSchema: string;
    breadcrumbSchema: string;
    faqSchema: string;
    productSchema: string;
  };
} {
  const {
    finalUrl,
    domain,
    statusCode,
    redirectChainCount,
    seo,
    onPage,
    offPage,
    structuredData,
    performance,
    mobile,
    security,
    accessibility,
    links,
    images = [],
    duplicateTitlesCount = 0,
    duplicateDescriptionsCount = 0,
    canonicalConflictsCount = 0,
  } = input;

  const checks: AuditCheck[] = [];

  // 1. SEO Audit Checks (8 primary + advanced)
  checks.push({
    id: 'seo-title',
    category: 'seo',
    label: 'Title Tag',
    status: !seo.title ? 'fail' : seo.titleLength >= 30 && seo.titleLength <= 65 ? 'pass' : 'warning',
    value: seo.title || 'Missing',
    charCount: seo.titleLength,
    recommended: '30–65 characters',
    weight: 2,
    source: 'browser',
    description: !seo.title
      ? 'No <title> tag was found. Search engines use it as the primary clickable headline.'
      : seo.titleLength < 30
        ? 'Title tag is short and may miss valuable keyword context.'
        : seo.titleLength > 65
          ? 'Title tag may be truncated in search results.'
          : 'Title tag length is within recommended search display range.',
    solution: 'Write a concise, descriptive title containing your primary topic near the front.',
    codeExample: `<title>${seo.title || `[Primary Topic] — ${domain}`}</title>`,
  });

  checks.push({
    id: 'seo-meta-description',
    category: 'seo',
    label: 'Meta Description',
    status: !seo.metaDescription ? 'fail' : seo.metaDescriptionLength >= 110 && seo.metaDescriptionLength <= 165 ? 'pass' : 'warning',
    value: seo.metaDescription || 'Missing',
    charCount: seo.metaDescriptionLength,
    recommended: '110–165 characters',
    weight: 1.5,
    source: 'browser',
    description: !seo.metaDescription
      ? 'No meta description detected. Search engines may generate an unpredictable snippet.'
      : seo.metaDescriptionLength < 110
        ? 'Meta description is brief; adding specific value propositions can improve click-through rate.'
        : seo.metaDescriptionLength > 165
          ? 'Meta description exceeds typical search snippet length and may be truncated.'
          : 'Meta description is well-sized and informative.',
    solution: 'Add a unique, compelling meta description summarizing the page value.',
    codeExample: `<meta name="description" content="${seo.metaDescription || `Explore ${domain}. [Add a clear 140–155 character summary of what visitors gain on this page.]`}" />`,
  });

  checks.push({
    id: 'seo-h1',
    category: 'seo',
    label: 'H1 Heading',
    status: seo.h1s.length === 1 ? 'pass' : seo.h1s.length === 0 ? 'fail' : 'warning',
    value: seo.h1s.length === 0 ? 'Missing' : seo.h1s.length === 1 ? seo.h1s[0] : `${seo.h1s.length} H1 tags detected`,
    recommended: 'Exactly 1 descriptive H1 tag',
    weight: 1.5,
    source: 'browser',
    description:
      seo.h1s.length === 0
        ? 'No <h1> heading found on the page.'
        : seo.h1s.length > 1
          ? `Multiple <h1> tags (${seo.h1s.length}) found; verify whether a single main heading is clearer.`
          : 'One clear H1 heading defines the primary page topic.',
    solution: 'Use one primary <h1> tag reflecting the main subject of the page.',
    codeExample: `<h1>${seo.h1s[0] || seo.title || `[Main Page Headline for ${domain}]`}</h1>`,
  });

  checks.push({
    id: 'seo-canonical',
    category: 'seo',
    label: 'Canonical URL',
    status: seo.canonical ? 'pass' : 'warning',
    value: seo.canonical || 'Not detected',
    recommended: 'Self-referencing absolute canonical URL',
    weight: 1.2,
    source: 'browser',
    description: seo.canonical
      ? `Canonical URL points to ${seo.canonical}.`
      : 'No canonical link tag found, which can increase duplicate URL risks across query strings or www/non-www variants.',
    solution: 'Add an absolute <link rel="canonical"> tag inside <head>.',
    codeExample: `<link rel="canonical" href="${finalUrl}" />`,
  });

  const ogKeys = Object.keys(seo.openGraph);
  checks.push({
    id: 'seo-og',
    category: 'seo',
    label: 'Open Graph Tags',
    status: ogKeys.includes('og:title') && ogKeys.includes('og:description') && ogKeys.includes('og:image') ? 'pass' : ogKeys.length > 0 ? 'warning' : 'fail',
    value: ogKeys.length > 0 ? `${ogKeys.length} tags (${ogKeys.slice(0, 4).join(', ')})` : 'Not detected',
    recommended: 'og:title, og:description, og:image, og:url',
    weight: 1,
    source: 'browser',
    description: ogKeys.length === 0
      ? 'No Open Graph metadata found; shared links on social platforms will lack rich previews.'
      : 'Open Graph tags control link preview cards on LinkedIn, Facebook, Slack, and Discord.',
    solution: 'Define og:title, og:description, og:image, and og:url in <head>.',
    codeExample: `<meta property="og:title" content="${seo.title || `[Page Title]`}" />\n<meta property="og:description" content="${seo.metaDescription || `[Page Description]`}" />\n<meta property="og:image" content="https://${domain}/og-image.png" />\n<meta property="og:url" content="${finalUrl}" />`,
  });

  const jsonLdItems = structuredData.filter((s) => s.format === 'JSON-LD');
  const invalidJsonLd = jsonLdItems.some((s) => !s.valid);
  checks.push({
    id: 'seo-schema',
    category: 'seo',
    label: 'Structured Data (JSON-LD)',
    status: invalidJsonLd ? 'fail' : jsonLdItems.length > 0 ? 'pass' : 'warning',
    value: jsonLdItems.length > 0
      ? `${jsonLdItems.length} item(s): ${Array.from(new Set(jsonLdItems.map((i) => i.type))).join(', ')}`
      : structuredData.length > 0
        ? `Microdata/RDFa detected (${structuredData.length})`
        : 'Not detected',
    recommended: 'Valid JSON-LD matching page entity',
    weight: 1,
    source: 'browser',
    description: invalidJsonLd
      ? 'One or more JSON-LD blocks contain syntax errors and cannot be parsed by search engines.'
      : jsonLdItems.length === 0
        ? 'No JSON-LD structured data detected.'
        : 'Valid JSON-LD structured data found.',
    solution: 'Add valid schema.org JSON-LD (Organization, Article, BreadcrumbList, or FAQPage).',
  });

  const altCoverage =
    accessibility.imagesTotal > 0
      ? Math.round(((accessibility.imagesTotal - accessibility.imagesMissingAlt) / accessibility.imagesTotal) * 100)
      : null;
  checks.push({
    id: 'seo-img-alt',
    category: 'seo',
    label: 'Image ALT Coverage',
    status:
      accessibility.imagesTotal === 0
        ? 'unavailable'
        : altCoverage === 100
          ? 'pass'
          : (altCoverage ?? 0) >= 80
            ? 'warning'
            : 'fail',
    value:
      accessibility.imagesTotal === 0
        ? 'No images detected'
        : `${altCoverage}% (${accessibility.imagesTotal - accessibility.imagesMissingAlt}/${accessibility.imagesTotal} have alt attribute)`,
    recommended: '100% descriptive ALT coverage',
    weight: 1,
    source: 'browser',
    description:
      accessibility.imagesTotal === 0
        ? 'No <img> elements were found in the HTML.'
        : accessibility.imagesMissingAlt > 0
          ? `${accessibility.imagesMissingAlt} image(s) are missing an alt attribute.`
          : 'All detected images include an alt attribute.',
    solution: 'Add descriptive alt attributes for informative images and alt="" for purely decorative images.',
    codeExample: `<img src="/example.webp" alt="Clear description of the visual subject" loading="lazy" />`,
  });

  checks.push({
    id: 'seo-indexable',
    category: 'seo',
    label: 'Indexability',
    status: seo.indexable ? 'pass' : 'fail',
    value: seo.indexable ? 'Indexable' : `Blocked (${seo.metaRobots || seo.xRobotsTag || `HTTP ${statusCode}`})`,
    recommended: 'Indexable HTTP 200 without noindex',
    weight: 2,
    source: 'browser',
    description: seo.indexable
      ? 'No noindex directive found in meta robots or X-Robots-Tag header.'
      : 'Page appears blocked from search indexing via robots directive or HTTP status.',
    solution: 'Remove unintended noindex directives if this page should appear in search results.',
  });

  // 2. Technical SEO
  checks.push({
    id: 'tech-robots-txt',
    category: 'technical',
    label: 'Robots.txt',
    status: !seo.robotsTxt.found ? 'warning' : seo.robotsTxt.allowsRoot === false ? 'fail' : 'pass',
    value: seo.robotsTxt.found
      ? `Found (HTTP ${seo.robotsTxt.status})${seo.robotsTxt.allowsRoot === false ? ' · Root disallowed' : ''}`
      : 'Not detected',
    recommended: 'Accessible /robots.txt with Sitemap link',
    weight: 1,
    source: 'server',
    description: seo.robotsTxt.found
      ? 'robots.txt guides search engine crawlers.'
      : 'No accessible robots.txt was found at the domain root.',
    solution: 'Publish a valid /robots.txt file referencing your XML sitemap.',
    codeExample: `User-agent: *\nAllow: /\nSitemap: https://${domain}/sitemap.xml`,
  });

  checks.push({
    id: 'tech-sitemap',
    category: 'technical',
    label: 'Sitemap.xml',
    status: seo.sitemapXml.found ? 'pass' : 'warning',
    value: seo.sitemapXml.found ? `Found (${seo.sitemapXml.urlCount} URLs detected)` : 'Not detected',
    recommended: 'Valid XML sitemap declared in robots.txt',
    weight: 1,
    source: 'server',
    description: seo.sitemapXml.found
      ? `Sitemap detected at ${seo.sitemapXml.url}.`
      : 'No sitemap.xml was discovered at standard locations or in robots.txt.',
    solution: 'Generate an XML sitemap listing canonical indexable URLs and submit it to search consoles.',
  });

  checks.push({
    id: 'tech-lang',
    category: 'technical',
    label: 'HTML Lang Attribute',
    status: seo.htmlLang ? 'pass' : 'warning',
    value: seo.htmlLang || 'Missing',
    recommended: 'Valid BCP-47 language code (e.g. en)',
    weight: 0.8,
    source: 'browser',
    description: seo.htmlLang
      ? `Document language declared as "${seo.htmlLang}".`
      : 'Missing lang attribute on <html> reduces accessibility and localization clarity.',
    solution: 'Set the lang attribute on the root <html> element.',
    codeExample: `<html lang="en">`,
  });

  checks.push({
    id: 'tech-favicon',
    category: 'technical',
    label: 'Favicon',
    status: seo.favicon ? 'pass' : 'warning',
    value: seo.favicon ? 'Detected' : 'Not declared in HTML',
    recommended: 'Declared SVG/PNG icon link tag',
    weight: 0.5,
    source: 'browser',
    description: seo.favicon ? 'Favicon link tag detected.' : 'No explicit <link rel="icon"> found.',
    solution: 'Include a crisp favicon in <head> for browser tabs and search results.',
    codeExample: `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
  });

  checks.push({
    id: 'tech-redirects',
    category: 'technical',
    label: 'Redirect Chain',
    status: redirectChainCount === 0 ? 'pass' : redirectChainCount === 1 ? 'pass' : redirectChainCount <= 2 ? 'warning' : 'fail',
    value: `${redirectChainCount} hop(s)`,
    recommended: '0–1 redirect hop',
    weight: 1,
    source: 'browser',
    description: redirectChainCount > 1
      ? `Multiple redirects (${redirectChainCount}) slow initial page load and waste crawl budget.`
      : 'Clean direct resolution.',
    solution: 'Point internal links and redirects straight to the final canonical URL.',
  });

  const brokenLinksCount = links.filter((l) => l.verdict === 'broken').length;
  const checkedLinksCount = links.filter((l) => l.verdict !== 'unchecked' && l.verdict !== 'unverified').length;
  checks.push({
    id: 'tech-broken-links',
    category: 'technical',
    label: 'Broken Links',
    status: checkedLinksCount === 0 ? 'unavailable' : brokenLinksCount === 0 ? 'pass' : brokenLinksCount <= 2 ? 'warning' : 'fail',
    value: checkedLinksCount === 0 ? 'Not checked' : `${brokenLinksCount} broken / ${checkedLinksCount} verified`,
    recommended: '0 broken links',
    weight: 1.5,
    source: 'browser',
    description: checkedLinksCount === 0
      ? 'Link status verification was disabled or no links could be verified.'
      : brokenLinksCount > 0
        ? `${brokenLinksCount} link(s) returned 4xx/5xx error responses.`
        : 'All verified links responded cleanly.',
    solution: 'Update or remove broken href targets and fix server errors on internal pages.',
  });

  checks.push({
    id: 'tech-twitter',
    category: 'technical',
    label: 'Twitter Card Metadata',
    status: Object.keys(seo.twitterCard).length > 0 ? 'pass' : 'warning',
    value: Object.keys(seo.twitterCard).length > 0 ? `${Object.keys(seo.twitterCard).length} tags` : 'Not detected',
    recommended: 'twitter:card, twitter:title, twitter:description',
    weight: 0.6,
    source: 'browser',
    description: 'Twitter/X Card tags control preview formatting when shared on X.',
    solution: 'Add twitter:card="summary_large_image" and matching title/description tags.',
  });

  // 3. Content Quality
  checks.push({
    id: 'content-words',
    category: 'content',
    label: 'Word Count',
    status: seo.wordCount >= 400 ? 'pass' : seo.wordCount >= 180 ? 'warning' : 'fail',
    value: `${seo.wordCount} words`,
    recommended: '400+ words for informational/landing pages (context-dependent)',
    weight: 1.5,
    source: 'browser',
    description: seo.thinContent
      ? 'Visible text volume is low; search engines may treat sparse pages as thin content depending on intent.'
      : 'Healthy visible text volume.',
    solution: 'Expand helpful, original explanations that directly answer visitor questions.',
  });

  checks.push({
    id: 'content-readability',
    category: 'content',
    label: 'Readability (Flesch Estimate)',
    status: seo.wordCount < 15 ? 'unavailable' : seo.readabilityScore >= 50 ? 'pass' : 'warning',
    value: seo.wordCount < 15 ? 'Insufficient text' : `${seo.readabilityScore}/100 (${seo.readabilityLabel})`,
    recommended: '50–80 for broad web readability',
    weight: 1,
    source: 'browser',
    description: 'Estimated reading ease computed from sentence length and syllable count.',
    solution: 'Use shorter sentences, scannable subheadings, and plain language.',
  });

  checks.push({
    id: 'content-ratio',
    category: 'content',
    label: 'Text-to-HTML Ratio',
    status: seo.textToHtmlRatio >= 15 ? 'pass' : seo.textToHtmlRatio >= 6 ? 'warning' : 'fail',
    value: `${seo.textToHtmlRatio}%`,
    recommended: '15%+ visible text relative to HTML',
    weight: 0.8,
    source: 'browser',
    description: 'Measures how much of the raw HTML document is visible text rather than markup or inline scripts.',
    solution: 'Move large inline scripts/styles into external cached assets and trim redundant DOM wrappers.',
  });

  checks.push({
    id: 'content-headings',
    category: 'content',
    label: 'Heading Hierarchy',
    status: seo.headings.length === 0 ? 'fail' : accessibility.headingSkips === 0 ? 'pass' : 'warning',
    value: seo.headings.length === 0 ? 'No headings' : `${seo.headings.length} headings · ${accessibility.headingSkips} skipped level(s)`,
    recommended: 'Sequential H1 → H2 → H3 structure',
    weight: 1,
    source: 'browser',
    description: accessibility.headingSkips > 0
      ? 'Heading levels jump (e.g. H2 directly to H4), making outline navigation harder.'
      : 'Logical heading hierarchy detected.',
    solution: 'Order headings sequentially without skipping levels for visual sizing.',
  });

  // 4. Performance Checks
  const ttfb = performance.timing.ttfbMs;
  checks.push({
    id: 'perf-ttfb',
    category: 'performance',
    label: 'Server Response (TTFB)',
    status: 'unavailable',
    value: ttfb === null ? 'Unavailable' : `${ttfb} ms (informational)`,
    recommended: '< 600 ms',
    weight: 0,
    source: 'server',
    description:
      'Time to first byte measured during this single HTTP session (shown for reference only and excluded from the numeric score so network jitter does not vary results between scans).',
    solution: 'Enable server caching, optimize backend queries, or use an edge CDN.',
  });

  checks.push({
    id: 'perf-html-size',
    category: 'performance',
    label: 'HTML Document Size',
    status: performance.htmlKb <= 100 ? 'pass' : performance.htmlKb <= 250 ? 'warning' : 'fail',
    value: `${performance.htmlKb} KB (decoded)`,
    recommended: '< 100 KB HTML',
    weight: 1,
    source: 'browser',
    description: 'Uncompressed HTML document payload size fetched.',
    solution: 'Reduce inline data blobs, unused markup, and oversized embedded SVGs.',
  });

  checks.push({
    id: 'perf-compression',
    category: 'performance',
    label: 'Response Compression',
    status: performance.compression ? 'pass' : 'warning',
    value: performance.compression || 'Not detected',
    recommended: 'Brotli (br) or GZIP',
    weight: 1,
    source: 'server',
    description: performance.compression
      ? `Server advertises "${performance.compression}" compression.`
      : 'No Content-Encoding header detected (note: fetch runtimes may strip or negotiate encoding transparently).',
    solution: 'Enable Brotli or GZIP compression on your web server or CDN.',
  });

  checks.push({
    id: 'perf-cache',
    category: 'performance',
    label: 'Caching Headers',
    status: performance.cacheControl ? 'pass' : 'warning',
    value: performance.cacheControl || 'Not exposed',
    recommended: 'Explicit Cache-Control policy',
    weight: 1,
    source: 'server',
    description: performance.cacheControl
      ? 'Cache-Control header present.'
      : 'No Cache-Control header returned on the HTML document.',
    solution: 'Set appropriate Cache-Control headers for HTML and immutable long-term caching for hashed static assets.',
  });

  checks.push({
    id: 'perf-render-blocking',
    category: 'performance',
    label: 'Render-Blocking Scripts',
    status: performance.renderBlockingScripts === 0 ? 'pass' : performance.renderBlockingScripts <= 2 ? 'warning' : 'fail',
    value: `${performance.renderBlockingScripts} script(s) in <head>`,
    recommended: '0 synchronous <head> scripts',
    weight: 1.5,
    source: 'browser',
    description: 'Synchronous scripts inside <head> pause HTML parsing and delay initial rendering.',
    solution: 'Add defer, async, or type="module" to non-critical scripts.',
    codeExample: `<script src="/app.js" defer></script>`,
  });

  checks.push({
    id: 'perf-lazy',
    category: 'performance',
    label: 'Image Lazy Loading',
    status: performance.imagesCount <= 1 ? 'unavailable' : performance.lazyImagesCount > 0 ? 'pass' : 'warning',
    value: performance.imagesCount === 0 ? 'No images' : `${performance.lazyImagesCount}/${performance.imagesCount} lazy-loaded`,
    recommended: 'loading="lazy" on below-the-fold images',
    weight: 0.8,
    source: 'browser',
    description: 'Lazy loading avoids downloading off-screen images during initial load.',
    solution: 'Add loading="lazy" to images below the fold (keep hero/LCP image eager).',
  });

  if (performance.liveTelemetry?.fcpMs != null) {
    const fcp = performance.liveTelemetry.fcpMs;
    checks.push({
      id: 'perf-fcp',
      category: 'performance',
      label: 'First Contentful Paint (Lab)',
      status: fcp <= 1800 ? 'pass' : fcp <= 3000 ? 'warning' : 'fail',
      value: `${fcp} ms`,
      recommended: '≤ 1800 ms (lab observation)',
      weight: 1.5,
      source: 'browser',
      description: 'Observed from live Chrome tab via PerformanceObserver/Paint Timing API.',
      solution: 'Eliminate render-blocking CSS/JS and optimize above-the-fold resources.',
    });
  }

  // 5. Security & SSL Checks
  checks.push({
    id: 'sec-https',
    category: 'security',
    label: 'HTTPS Encryption',
    status: security.isHttps ? 'pass' : 'fail',
    value: security.isHttps ? 'Enabled' : 'HTTP (Insecure)',
    recommended: 'HTTPS enforced across all pages',
    weight: 2.5,
    source: 'browser',
    description: security.isHttps
      ? 'Final URL uses encrypted HTTPS transport.'
      : 'Site served over unencrypted HTTP.',
    solution: 'Install an SSL/TLS certificate and redirect all HTTP traffic to HTTPS.',
  });

  checks.push({
    id: 'sec-ssl-expiry',
    category: 'security',
    label: 'SSL Certificate Expiry',
    status: !security.ssl
      ? 'unavailable'
      : (security.ssl.daysRemaining ?? 0) > 21
        ? 'pass'
        : (security.ssl.daysRemaining ?? 0) > 0
          ? 'warning'
          : 'fail',
    value: security.ssl?.validTo
      ? `Expires ${new Date(security.ssl.validTo).toLocaleDateString()} (${security.ssl.daysRemaining}d)`
      : security.sslSourceNote,
    recommended: 'Valid TLS cert with > 21 days remaining',
    weight: 1.5,
    source: 'server',
    description: security.ssl
      ? `Issuer: ${security.ssl.issuer || 'Unknown'} · Protocol: ${security.ssl.protocol || 'Unknown'}`
      : 'Browser fetch APIs do not expose raw TLS certificate expiration inside Chrome extensions.',
    solution: 'Enable automated certificate renewal (e.g. Let’s Encrypt or managed CDN TLS).',
  });

  checks.push({
    id: 'sec-mixed',
    category: 'security',
    label: 'Mixed Content',
    status: !security.isHttps ? 'unavailable' : security.mixedContentUrls.length === 0 ? 'pass' : 'fail',
    value: !security.isHttps ? 'N/A (HTTP)' : security.mixedContentUrls.length === 0 ? 'None detected' : `${security.mixedContentUrls.length} insecure asset(s)`,
    recommended: '0 HTTP resources on HTTPS pages',
    weight: 1.5,
    source: 'browser',
    description: 'Insecure http:// images, scripts, or stylesheets weaken HTTPS protection.',
    solution: 'Upgrade all embedded asset URLs to https://.',
  });

  checks.push({
    id: 'sec-hsts',
    category: 'security',
    label: 'Strict-Transport-Security (HSTS)',
    status: security.headers.hsts ? 'pass' : 'warning',
    value: security.headers.hsts || 'Missing',
    recommended: 'max-age=31536000; includeSubDomains',
    weight: 1.2,
    source: 'server',
    description: 'HSTS forces browsers to connect strictly over HTTPS.',
    solution: 'Add Strict-Transport-Security response header.',
    codeExample: `Strict-Transport-Security: max-age=31536000; includeSubDomains`,
  });

  checks.push({
    id: 'sec-csp',
    category: 'security',
    label: 'Content-Security-Policy (CSP)',
    status: security.headers.csp ? 'pass' : 'warning',
    value: security.headers.csp ? 'Configured' : 'Missing',
    recommended: 'Restrictive CSP header',
    weight: 1.2,
    source: 'server',
    description: 'CSP reduces cross-site scripting and unauthorized resource injection risks.',
    solution: 'Deploy a tested Content-Security-Policy header starting in Report-Only mode.',
    codeExample: `Content-Security-Policy: default-src 'self'; object-src 'none'; frame-ancestors 'self'`,
  });

  checks.push({
    id: 'sec-xfo',
    category: 'security',
    label: 'X-Frame-Options',
    status: security.headers.xFrameOptions || (security.headers.csp || '').includes('frame-ancestors') ? 'pass' : 'warning',
    value: security.headers.xFrameOptions || ((security.headers.csp || '').includes('frame-ancestors') ? 'Protected via CSP' : 'Missing'),
    recommended: 'SAMEORIGIN or DENY',
    weight: 0.9,
    source: 'server',
    description: 'Protects visitors against clickjacking attacks in hidden iframes.',
    solution: 'Send X-Frame-Options: SAMEORIGIN (or CSP frame-ancestors).',
    codeExample: `X-Frame-Options: SAMEORIGIN`,
  });

  checks.push({
    id: 'sec-xcto',
    category: 'security',
    label: 'X-Content-Type-Options',
    status: security.headers.xContentTypeOptions?.toLowerCase() === 'nosniff' ? 'pass' : 'warning',
    value: security.headers.xContentTypeOptions || 'Missing',
    recommended: 'nosniff',
    weight: 0.8,
    source: 'server',
    description: 'Prevents browsers from MIME-sniffing responses away from declared Content-Type.',
    solution: 'Add X-Content-Type-Options: nosniff.',
    codeExample: `X-Content-Type-Options: nosniff`,
  });

  checks.push({
    id: 'sec-referrer',
    category: 'security',
    label: 'Referrer-Policy',
    status: security.headers.referrerPolicy ? 'pass' : 'warning',
    value: security.headers.referrerPolicy || 'Missing',
    recommended: 'strict-origin-when-cross-origin',
    weight: 0.7,
    source: 'server',
    description: 'Controls how much referrer URL information is shared on outbound clicks.',
    solution: 'Add Referrer-Policy: strict-origin-when-cross-origin.',
    codeExample: `Referrer-Policy: strict-origin-when-cross-origin`,
  });

  checks.push({
    id: 'sec-permissions',
    category: 'security',
    label: 'Permissions-Policy',
    status: security.headers.permissionsPolicy ? 'pass' : 'warning',
    value: security.headers.permissionsPolicy ? 'Configured' : 'Missing',
    recommended: 'Disable unused browser APIs',
    weight: 0.6,
    source: 'server',
    description: 'Restricts sensitive browser features like camera, microphone, and geolocation.',
    solution: 'Define Permissions-Policy to disable unused device capabilities.',
    codeExample: `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
  });

  checks.push({
    id: 'sec-http-redirect',
    category: 'security',
    label: 'HTTP-to-HTTPS Redirect',
    status: security.httpRedirectsToHttps === null ? 'unavailable' : security.httpRedirectsToHttps ? 'pass' : 'fail',
    value: security.httpRedirectsToHttps === null ? 'Unavailable' : security.httpRedirectsToHttps ? 'Redirects to HTTPS' : 'Does not enforce HTTPS redirect',
    recommended: '301 redirect HTTP → HTTPS',
    weight: 1.5,
    source: 'server',
    description: 'Visitors typing the domain without https:// should be automatically upgraded.',
    solution: 'Configure a permanent 301 redirect from http:// to https:// at your server or CDN.',
  });

  checks.push({
    id: 'sec-cookies',
    category: 'security',
    label: 'Cookie Security Flags',
    status: !security.setCookiePresent
      ? 'unavailable'
      : security.setCookieFlags?.secure && security.setCookieFlags?.httpOnly && security.setCookieFlags?.sameSite
        ? 'pass'
        : 'warning',
    value: !security.setCookiePresent
      ? 'No Set-Cookie header exposed'
      : `Secure:${security.setCookieFlags?.secure ? 'Yes' : 'No'} · HttpOnly:${security.setCookieFlags?.httpOnly ? 'Yes' : 'No'} · SameSite:${security.setCookieFlags?.sameSite ? 'Yes' : 'No'}`,
    recommended: 'Secure; HttpOnly; SameSite=Lax/Strict',
    weight: 0.8,
    source: 'server',
    description: 'Secure cookie attributes reduce session hijacking and CSRF risks.',
    solution: 'Set Secure, HttpOnly, and SameSite flags on authentication/session cookies.',
  });

  checks.push({
    id: 'sec-form-actions',
    category: 'security',
    label: 'Insecure Form Actions',
    status: security.insecureFormActions.length === 0 ? 'pass' : 'fail',
    value: security.insecureFormActions.length === 0 ? 'None detected' : `${security.insecureFormActions.length} http:// form action(s)`,
    recommended: 'Submit all forms over HTTPS',
    weight: 1.2,
    source: 'browser',
    description: 'Forms submitting to http:// expose user input in plaintext.',
    solution: 'Update form action URLs to https:// endpoints.',
  });

  // Advanced Technical SEO & Performance Signals
  checks.push({
    id: 'tech-hreflang',
    category: 'technical',
    label: 'Hreflang Localization',
    status: seo.hreflang.length > 0 ? 'pass' : 'unavailable',
    value: seo.hreflang.length > 0 ? `${seo.hreflang.length} tag(s): ${seo.hreflang.map((h) => h.lang).slice(0, 5).join(', ')}` : 'Not declared (optional for single-language sites)',
    recommended: 'Self-referencing hreflang for multilingual sites',
    weight: 0.5,
    source: 'browser',
    description: 'Helps search engines serve the right regional or language version.',
    solution: 'Add <link rel="alternate" hreflang="..." href="..." /> tags if serving multiple languages.',
  });

  checks.push({
    id: 'tech-breadcrumbs',
    category: 'technical',
    label: 'Breadcrumbs Signal',
    status: seo.breadcrumbsDetected ? 'pass' : 'warning',
    value: seo.breadcrumbsDetected ? 'Detected' : 'Not detected',
    recommended: 'Semantic breadcrumb nav & BreadcrumbList schema',
    weight: 0.5,
    source: 'browser',
    description: 'Breadcrumbs clarify site hierarchy for both visitors and search engines.',
    solution: 'Add accessible breadcrumb navigation paired with BreadcrumbList JSON-LD.',
  });

  checks.push({
    id: 'tech-trailing-slash',
    category: 'technical',
    label: 'URL Trailing Slash Consistency',
    status: seo.trailingSlashConsistent ? 'pass' : 'warning',
    value: seo.trailingSlashConsistent ? 'Consistent' : 'Mixed trailing slashes on internal URLs',
    recommended: 'Consistent trailing-slash policy across URLs',
    weight: 0.6,
    source: 'browser',
    description: 'Mixing /about and /about/ can split ranking signals across duplicate paths.',
    solution: 'Standardize internal links and canonical tags to one trailing-slash format.',
  });

  checks.push({
    id: 'tech-anchors',
    category: 'technical',
    label: 'Descriptive Anchor Text',
    status: (seo.genericAnchorsCount ?? 0) === 0 ? 'pass' : 'warning',
    value: `${seo.genericAnchorsCount ?? 0} generic link label(s)`,
    recommended: 'Avoid vague labels like "click here" or "read more"',
    weight: 0.6,
    source: 'browser',
    description: 'Descriptive anchor text helps users and search engines understand linked pages.',
    solution: 'Replace generic link text with concise phrases describing the destination.',
  });

  if (duplicateTitlesCount > 0 || duplicateDescriptionsCount > 0 || canonicalConflictsCount > 0) {
    checks.push({
      id: 'tech-crawl-dupes',
      category: 'technical',
      label: 'Crawl Duplicates & Canonical Conflicts',
      status: 'warning',
      value: `${duplicateTitlesCount} dup titles · ${duplicateDescriptionsCount} dup descriptions · ${canonicalConflictsCount} canonical conflicts`,
      recommended: 'Unique title/description and consistent canonicals',
      weight: 1.5,
      source: 'browser',
      description: 'Duplicate metadata across crawled pages reduces differentiation in search results.',
      solution: 'Give every indexable page a unique title, description, and self-referencing canonical.',
    });
  }

  checks.push({
    id: 'perf-modern-images',
    category: 'performance',
    label: 'Modern Image Formats',
    status: performance.imagesCount === 0
      ? 'unavailable'
      : performance.modernImageFormatCount / performance.imagesCount >= 0.5
        ? 'pass'
        : 'warning',
    value: performance.imagesCount === 0 ? 'No images' : `${performance.modernImageFormatCount}/${performance.imagesCount} WebP/AVIF/SVG`,
    recommended: 'Serve photos as WebP or AVIF',
    weight: 0.8,
    source: 'browser',
    description: 'Modern image formats significantly cut transfer sizes compared to unoptimized PNG/JPEG.',
    solution: 'Convert large raster photos to WebP or AVIF.',
  });

  checks.push({
    id: 'perf-fonts',
    category: 'performance',
    label: 'Font Loading Signals',
    status: performance.fontsCount > 0 ? 'pass' : 'unavailable',
    value: performance.fontsCount > 0 ? `${performance.fontsCount} font link/preload tag(s)` : 'No external webfont tags detected',
    recommended: 'Preload critical WOFF2 fonts with font-display: swap',
    weight: 0.5,
    source: 'browser',
    description: 'Preloading primary fonts avoids invisible text delays (FOIT).',
    solution: 'Use font-display: swap and limit loaded font families/weights.',
  });

  // 6. Mobile Friendly Checks
  checks.push({
    id: 'mob-viewport',
    category: 'mobile',
    label: 'Viewport Meta Tag',
    status: mobile.hasViewport && mobile.hasDeviceWidth ? 'pass' : mobile.hasViewport ? 'warning' : 'fail',
    value: mobile.viewportContent || 'Missing',
    recommended: 'width=device-width, initial-scale=1',
    weight: 2.5,
    source: 'browser',
    description: mobile.hasViewport
      ? 'Viewport tag informs mobile browsers how to scale the layout.'
      : 'Missing viewport meta tag causes mobile devices to render a tiny desktop layout.',
    solution: 'Add the standard responsive viewport meta tag inside <head>.',
    codeExample: `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
  });

  checks.push({
    id: 'mob-zoom',
    category: 'mobile',
    label: 'Pinch-to-Zoom Allowed',
    status: !mobile.hasViewport ? 'unavailable' : mobile.blocksZoom ? 'warning' : 'pass',
    value: !mobile.hasViewport ? 'No viewport tag' : mobile.blocksZoom ? 'Zoom restricted' : 'Allowed',
    recommended: 'Allow user scaling for accessibility',
    weight: 1,
    source: 'browser',
    description: mobile.blocksZoom
      ? 'Disabling zoom hurts accessibility for low-vision visitors.'
      : 'Users can zoom freely on mobile.',
    solution: 'Remove user-scalable=no and maximum-scale=1 from the viewport meta tag.',
  });

  checks.push({
    id: 'mob-resp-images',
    category: 'mobile',
    label: 'Responsive Image Attributes',
    status: mobile.totalImagesCount === 0 ? 'unavailable' : mobile.responsiveImagesCount > 0 ? 'pass' : 'warning',
    value: mobile.totalImagesCount === 0 ? 'No images' : `${mobile.responsiveImagesCount}/${mobile.totalImagesCount} use srcset/sizes`,
    recommended: 'srcset & sizes on large hero/content images',
    weight: 0.8,
    source: 'browser',
    description: 'Serving appropriately sized images avoids downloading oversized desktop photos on phones.',
    solution: 'Provide srcset and sizes attributes for key raster images.',
  });

  checks.push({
    id: 'mob-overflow',
    category: 'mobile',
    label: 'Horizontal Overflow (Live)',
    status: mobile.liveOverflow === null ? 'unavailable' : mobile.liveOverflow ? 'fail' : 'pass',
    value: mobile.liveOverflow === null ? 'Unavailable (requires open-tab inspection)' : mobile.liveOverflow ? 'Overflow detected' : 'Fits viewport',
    recommended: 'No horizontal scroll on narrow screens',
    weight: 1.5,
    source: 'browser',
    description: 'Measured directly from computed scrollWidth vs innerWidth when inspecting an open Chrome tab.',
    solution: 'Ensure tables, images, and containers use max-width: 100% or horizontal overflow wrappers.',
  });

  // 7. Accessibility Checks
  checks.push({
    id: 'a11y-labels',
    category: 'accessibility',
    label: 'Form Input Labels',
    status: accessibility.formInputsTotal === 0 ? 'unavailable' : accessibility.formInputsMissingLabel === 0 ? 'pass' : 'fail',
    value: accessibility.formInputsTotal === 0 ? 'No form fields' : `${accessibility.formInputsMissingLabel} missing / ${accessibility.formInputsTotal} fields`,
    recommended: 'All form controls labeled',
    weight: 1.2,
    source: 'browser',
    description: 'Unlabeled inputs cannot be reliably identified by screen readers.',
    solution: 'Pair every input with <label for="..."> or an explicit aria-label.',
  });

  checks.push({
    id: 'a11y-empty-controls',
    category: 'accessibility',
    label: 'Empty Buttons & Links',
    status: accessibility.emptyButtons + accessibility.emptyLinks === 0 ? 'pass' : 'warning',
    value: `${accessibility.emptyButtons} empty button(s), ${accessibility.emptyLinks} empty link(s)`,
    recommended: '0 unlabeled interactive controls',
    weight: 1,
    source: 'browser',
    description: 'Icon-only buttons and links need visible text or aria-label descriptions.',
    solution: 'Add aria-label attributes to icon-only buttons and links.',
  });

  checks.push({
    id: 'a11y-landmarks',
    category: 'accessibility',
    label: 'Semantic Landmarks',
    status: accessibility.landmarks.includes('main') && accessibility.landmarks.length >= 2 ? 'pass' : accessibility.landmarks.length > 0 ? 'warning' : 'fail',
    value: accessibility.landmarks.length > 0 ? accessibility.landmarks.join(', ') : 'None detected',
    recommended: 'header, nav, main, footer',
    weight: 0.8,
    source: 'browser',
    description: 'Landmarks allow keyboard and screen reader users to jump directly to main content.',
    solution: 'Wrap primary content in <main> alongside semantic <header>, <nav>, and <footer> elements.',
  });

  // On-Page deep checks
  if (onPage) {
    checks.push({
      id: 'seo-url-clean',
      category: 'seo',
      label: 'SEO-Friendly URL Structure',
      status: onPage.urlAudit.isClean ? 'pass' : onPage.urlAudit.issues.length <= 2 ? 'warning' : 'fail',
      value: onPage.urlAudit.isClean ? 'Clean' : onPage.urlAudit.issues.join(' · '),
      recommended: 'Short, lowercase, hyphenated URLs without query clutter',
      weight: 0.9,
      source: 'browser',
      description: 'Clean descriptive URLs improve click-through rates and crawl efficiency.',
      solution: 'Use lowercase, hyphen-separated words and avoid unnecessary parameters.',
    });

    checks.push({
      id: 'seo-eeat',
      category: 'content',
      label: 'On-Page E-E-A-T Trust Signals',
      status: onPage.eeat.scoreSignalsPresent >= 6 ? 'pass' : onPage.eeat.scoreSignalsPresent >= 3 ? 'warning' : 'fail',
      value: `${onPage.eeat.scoreSignalsPresent}/${onPage.eeat.scoreSignalsTotal} signals detected`,
      recommended: 'Author, dates, About, Contact, Privacy, Terms, Copyright',
      weight: 1,
      source: 'browser',
      description: 'Visible trust and authorship signals help visitors and search quality evaluators verify credibility.',
      solution: 'Add clear About, Contact, Privacy Policy, Terms links, and author/date info where relevant.',
    });

    checks.push({
      id: 'sec-target-blank',
      category: 'security',
      label: 'External target="_blank" Safety',
      status: onPage.linkArchitecture.targetBlankUnsafe === 0 ? 'pass' : 'warning',
      value: onPage.linkArchitecture.targetBlankUnsafe === 0
        ? 'All safe'
        : `${onPage.linkArchitecture.targetBlankUnsafe} link(s) missing rel="noopener"`,
      recommended: 'Add rel="noopener noreferrer" on target="_blank" links',
      weight: 0.5,
      source: 'browser',
      description: 'Protects older browsers from reverse tabnabbing when opening external tabs.',
      solution: 'Include rel="noopener noreferrer" on links using target="_blank".',
    });
  }

  // Off-Page observable checks (zero fabricated backlink/traffic metrics)
  if (offPage) {
    checks.push({
      id: 'offpage-social',
      category: 'offpage',
      label: 'Social & Brand Entity Links',
      status: offPage.socialProfiles.length >= 2 || offPage.sameAsUrls.length > 0 ? 'pass' : 'warning',
      value: `${offPage.socialProfiles.length} social profile(s) · ${offPage.sameAsUrls.length} sameAs URL(s)`,
      recommended: 'Link official brand profiles and include JSON-LD sameAs',
      weight: 1,
      source: 'browser',
      description: 'Consistent social links and Organization sameAs schema strengthen brand entity disambiguation.',
      solution: 'Link verified official social profiles and add them to Organization sameAs JSON-LD.',
    });

    checks.push({
      id: 'offpage-outbound',
      category: 'offpage',
      label: 'Outbound Link Hygiene',
      status: offPage.outboundProfile.insecureHttpLinks > 0 ? 'warning' : 'pass',
      value: `${offPage.outboundProfile.totalExternalLinks} external (${offPage.outboundProfile.uniqueExternalDomains} domains) · ${offPage.outboundProfile.insecureHttpLinks} HTTP`,
      recommended: 'HTTPS outbound citations with proper rel="nofollow/sponsored/ugc"',
      weight: 0.8,
      source: 'browser',
      description: 'Clean outbound linking avoids sending visitors to insecure http:// destinations.',
      solution: 'Upgrade http:// external links to https:// and label paid links with rel="sponsored".',
    });

    checks.push({
      id: 'offpage-email-trust',
      category: 'offpage',
      label: 'Brand Email DNS Trust (SPF & DMARC)',
      status: offPage.emailTrust.hasSpf && offPage.emailTrust.hasDmarc ? 'pass' : offPage.emailTrust.hasSpf || offPage.emailTrust.hasDmarc ? 'warning' : 'unavailable',
      value: `SPF: ${offPage.emailTrust.hasSpf ? 'Yes' : 'No'} · DMARC: ${offPage.emailTrust.hasDmarc ? 'Yes' : 'No'} · MX: ${offPage.emailTrust.mxCount}`,
      recommended: 'Published SPF and DMARC DNS TXT records',
      weight: 0.9,
      source: 'server',
      description: 'SPF and DMARC protect your brand domain from email spoofing and phishing abuse.',
      solution: 'Publish valid v=spf1 and _dmarc TXT records at your DNS provider.',
    });

    const foundTrustFiles = offPage.discoveryFiles.filter((f) => f.found).map((f) => f.path);
    checks.push({
      id: 'offpage-discovery-files',
      category: 'offpage',
      label: 'Trust & Discovery Files',
      status: foundTrustFiles.length > 0 ? 'pass' : 'warning',
      value: foundTrustFiles.length > 0 ? foundTrustFiles.join(', ') : 'None found (security.txt, ads.txt, llms.txt)',
      recommended: 'Publish /.well-known/security.txt (and ads.txt/llms.txt if applicable)',
      weight: 0.6,
      source: 'server',
      description: 'Public trust files help security researchers, advertisers, and AI crawlers verify site ownership.',
      solution: 'Add /.well-known/security.txt for vulnerability disclosure and optional /llms.txt for AI discovery.',
    });

    checks.push({
      id: 'offpage-feeds',
      category: 'offpage',
      label: 'RSS / Atom Syndication & Manifest',
      status: offPage.feeds.length > 0 || offPage.hasWebManifest ? 'pass' : 'unavailable',
      value: `${offPage.feeds.length} feed(s) · Manifest: ${offPage.hasWebManifest ? 'Yes' : 'No'}`,
      recommended: 'RSS/Atom feed for content sites; manifest for web apps',
      weight: 0.5,
      source: 'browser',
      description: 'Feeds support content syndication and brand discovery across readers and aggregators.',
      solution: 'Expose <link rel="alternate" type="application/rss+xml"> for blogs/news or a web manifest for apps.',
    });

    checks.push({
      id: 'offpage-backlinks-external',
      category: 'offpage',
      label: 'Inbound Backlinks & Domain Authority',
      status: 'unavailable',
      value: 'Requires external data',
      recommended: 'Inspect via Google Search Console, Ahrefs, Semrush, or Moz',
      weight: 1,
      source: 'server',
      description: 'Inbound backlink counts, referring domains, and DA/DR require third-party web-wide crawl indexes and are never fabricated.',
      solution: 'Use the Research Hub links in the Off-Page SEO tab or optional OpenPageRank key in Settings.',
    });
  }

  // Compute Category Scores
  const seoScore = computeCategoryScore('seo', 'SEO Audit', checks.filter((c) => c.category === 'seo'));
  const perfScore = computeCategoryScore('performance', 'Performance', checks.filter((c) => c.category === 'performance'));
  const secScore = computeCategoryScore('security', 'Security & SSL', checks.filter((c) => c.category === 'security'));
  const mobScore = computeCategoryScore('mobile', 'Mobile Friendly', checks.filter((c) => c.category === 'mobile'));
  const techScore = computeCategoryScore('technical', 'Technical SEO', checks.filter((c) => c.category === 'technical'));
  const contentScore = computeCategoryScore('content', 'Content Quality', checks.filter((c) => c.category === 'content'));
  const healthScore = computeCategoryScore('health', 'Website Health', checks);
  const overallScore = computeCategoryScore('overall', 'Overall Score', [
    ...checks.filter((c) => c.category === 'seo' || c.category === 'technical' || c.category === 'security' || c.category === 'mobile' || c.category === 'performance' || c.category === 'content'),
  ]);

  const scores: Record<CategoryScore['id'], CategoryScore> = {
    overall: overallScore,
    seo: seoScore,
    performance: perfScore,
    security: secScore,
    mobile: mobScore,
    technical: techScore,
    content: contentScore,
    health: healthScore,
  };

  // Build Action Center items
  const actions: ActionItem[] = checks.map((c) => {
    let priority: ActionItem['priority'] = 'passed';
    if (c.status === 'fail') {
      priority = (c.weight ?? 1) >= 2 ? 'critical' : 'high';
    } else if (c.status === 'warning') {
      priority = (c.weight ?? 1) >= 1.2 ? 'medium' : 'low';
    } else if (c.status === 'unavailable') {
      priority = 'low';
    }
    return {
      id: c.id,
      title: c.label,
      priority: c.status === 'unavailable' ? 'passed' : priority,
      category: c.category,
      currentCondition: c.value,
      whyItMatters: c.description,
      solution: c.solution || 'No change required.',
      steps: [
        `Open the template or server config controlling ${c.label}.`,
        c.solution || 'Maintain the current compliant configuration.',
        'Re-run Website Analyser Pro to confirm the updated check passes.',
      ],
      codeExample: c.codeExample,
      fixed: false,
      recheckable: true,
    };
  }).filter((a) => {
    const src = checks.find((c) => c.id === a.id);
    return src?.status !== 'unavailable';
  });

  // Sort actions by priority order
  const order: Record<ActionItem['priority'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    passed: 4,
  };
  actions.sort((a, b) => order[a.priority] - order[b.priority]);

  // Automatic SEO Code Generator (using actual site data + clear user placeholders)
  const cleanTitle = seo.title || `[Primary Topic] — ${domain}`;
  const cleanDesc = seo.metaDescription || `[Write a compelling 140–155 character description for ${domain}.]`;
  const origin = (() => {
    try {
      return new URL(finalUrl).origin;
    } catch {
      return `https://${domain}`;
    }
  })();

  const generatedCode = {
    titleTag: `<title>${cleanTitle}</title>`,
    metaDescriptionTag: `<meta name="description" content="${cleanDesc.replace(/"/g, '&quot;')}" />`,
    canonicalTag: `<link rel="canonical" href="${finalUrl}" />`,
    robotsTag: `<meta name="robots" content="index, follow" />`,
    viewportTag: `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
    htmlLangTag: `<html lang="${seo.htmlLang || 'en'}">`,
    imageAltSnippets:
      images.filter((img) => img.alt === null || img.isEmptyAlt).length > 0
        ? images
            .filter((img) => img.alt === null || img.isEmptyAlt)
            .slice(0, 12)
            .map((img) => `<img src="${img.src}" alt="${img.suggestedAlt.replace(/"/g, '&quot;')}" loading="lazy" />`)
            .join('\n')
        : `<!-- All detected images already include an alt attribute -->\n<img src="/example.webp" alt="[Clear description of the image subject]" loading="lazy" />`,
    openGraphTags: [
      `<meta property="og:type" content="website" />`,
      `<meta property="og:title" content="${cleanTitle.replace(/"/g, '&quot;')}" />`,
      `<meta property="og:description" content="${cleanDesc.replace(/"/g, '&quot;')}" />`,
      `<meta property="og:url" content="${finalUrl}" />`,
      `<meta property="og:image" content="${seo.openGraph['og:image'] || `${origin}/og-image.png`}" />`,
    ].join('\n'),
    twitterCardTags: [
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${cleanTitle.replace(/"/g, '&quot;')}" />`,
      `<meta name="twitter:description" content="${cleanDesc.replace(/"/g, '&quot;')}" />`,
      `<meta name="twitter:image" content="${seo.twitterCard['twitter:image'] || seo.openGraph['og:image'] || `${origin}/og-image.png`}" />`,
    ].join('\n'),
    organizationSchema: JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: seo.openGraph['og:site_name'] || domain,
        url: origin,
        logo: seo.favicon || `${origin}/logo.png`,
        sameAs: ['[Add LinkedIn / X / GitHub profile URL]'],
      },
      null,
      2
    ),
    localBusinessSchema: JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        name: seo.openGraph['og:site_name'] || domain,
        url: origin,
        telephone: '[+1-555-0100]',
        address: {
          '@type': 'PostalAddress',
          streetAddress: '[Street Address]',
          addressLocality: '[City]',
          addressCountry: '[Country Code]',
        },
      },
      null,
      2
    ),
    articleSchema: JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: seo.h1s[0] || cleanTitle,
        description: cleanDesc,
        url: finalUrl,
        author: { '@type': 'Person', name: '[Author Name]' },
        datePublished: '[YYYY-MM-DD]',
      },
      null,
      2
    ),
    breadcrumbSchema: JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: origin },
          { '@type': 'ListItem', position: 2, name: seo.h1s[0] || cleanTitle, item: finalUrl },
        ],
      },
      null,
      2
    ),
    faqSchema: JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: '[Add common customer question]',
            acceptedAnswer: { '@type': 'Answer', text: '[Add concise, accurate answer]' },
          },
        ],
      },
      null,
      2
    ),
    productSchema: JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: seo.h1s[0] || '[Product Name]',
        description: cleanDesc,
        image: seo.openGraph['og:image'] || `${origin}/product.png`,
        offers: {
          '@type': 'Offer',
          price: '[0.00]',
          priceCurrency: '[USD]',
          availability: 'https://schema.org/InStock',
        },
      },
      null,
      2
    ),
  };

  return { checks, scores, actions, generatedCode };
}
