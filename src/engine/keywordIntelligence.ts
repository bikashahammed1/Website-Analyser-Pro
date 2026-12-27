import type {
  AiCrawlerAccess,
  DiscoveryFileResult,
  FetchResponse,
  KeywordIntelligenceReport,
  OffPageSeoDetails,
  OnPageSeoDetails,
  SchemaItem,
  ScoredSeoKeyword,
  SeoData,
} from './types';

const EXTRA_STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had', 'her', 'was',
  'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old',
  'see', 'two', 'way', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that',
  'with', 'this', 'from', 'have', 'they', 'will', 'your', 'more', 'when', 'what', 'were',
  'them', 'then', 'into', 'than', 'some', 'such', 'only', 'also', 'very', 'just', 'like',
  'over', 'each', 'about', 'after', 'which', 'their', 'there', 'would', 'could', 'other',
  'been', 'does', 'here', 'even', 'most', 'made', 'both', 'many', 'being', 'those', 'home',
  'menu', 'skip', 'next', 'prev', 'back', 'close', 'open', 'read', 'click', 'view', 'page',
  'sign', 'log', 'www', 'http', 'https', 'com', 'org', 'net', 'null', 'true', 'false', 'nbsp',
  'copyright', 'reserved', 'rights', 'privacy', 'terms', 'policy', 'cookies', 'cookie',
]);

const AI_CRAWLERS: Array<{ bot: string; platform: string }> = [
  { bot: 'GPTBot', platform: 'OpenAI (Training & Crawl)' },
  { bot: 'OAI-SearchBot', platform: 'ChatGPT Search' },
  { bot: 'ChatGPT-User', platform: 'ChatGPT Live Browsing' },
  { bot: 'Google-Extended', platform: 'Google Gemini / AI Control' },
  { bot: 'PerplexityBot', platform: 'Perplexity AI Search' },
  { bot: 'ClaudeBot', platform: 'Anthropic Claude' },
  { bot: 'anthropic-ai', platform: 'Anthropic Crawler' },
  { bot: 'CCBot', platform: 'Common Crawl (AI Datasets)' },
  { bot: 'Applebot-Extended', platform: 'Apple Intelligence' },
];

function scoreToTier(score: number): 'Strong' | 'Good' | 'Fair' | 'Weak' {
  if (score >= 75) return 'Strong';
  if (score >= 55) return 'Good';
  if (score >= 35) return 'Fair';
  return 'Weak';
}

function detectIntent(keyword: string): string {
  const k = keyword.toLowerCase();
  if (/(buy|price|cost|cheap|discount|deal|order|shop|plan|pricing|subscribe|trial|free)/.test(k)) {
    return 'Transactional';
  }
  if (/(best|top|vs|compare|review|alternative|rating|tool|software|service|platform)/.test(k)) {
    return 'Commercial';
  }
  if (/(how|what|why|when|where|guide|tutorial|learn|tips|definition|examples|steps)/.test(k)) {
    return 'Informational';
  }
  if (/(login|sign in|official|website|portal|download|support|contact|docs|documentation)/.test(k)) {
    return 'Navigational';
  }
  return 'Informational / Mixed';
}

function parseAiCrawlersFromRobots(robotsText: string): AiCrawlerAccess[] {
  const lines = (robotsText || '').split(/\r?\n/);
  const rules = new Map<string, { allowRoot: boolean; disallowRoot: boolean }>();
  let currentAgents: string[] = [];

  for (const raw of lines) {
    const line = raw.split('#')[0].trim();
    if (!line) {
      continue;
    }
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (key === 'user-agent') {
      const lower = val.toLowerCase();
      currentAgents = [lower];
      if (!rules.has(lower)) {
        rules.set(lower, { allowRoot: false, disallowRoot: false });
      }
    } else if (key === 'disallow' && val === '/') {
      for (const a of currentAgents) {
        const entry = rules.get(a) || { allowRoot: false, disallowRoot: false };
        entry.disallowRoot = true;
        rules.set(a, entry);
      }
    } else if (key === 'allow' && val === '/') {
      for (const a of currentAgents) {
        const entry = rules.get(a) || { allowRoot: false, disallowRoot: false };
        entry.allowRoot = true;
        rules.set(a, entry);
      }
    }
  }

  const wildcard = rules.get('*');

  return AI_CRAWLERS.map(({ bot, platform }) => {
    const specific = rules.get(bot.toLowerCase());
    if (specific) {
      if (specific.disallowRoot && !specific.allowRoot) {
        return { bot, platform, status: 'Blocked', note: 'Explicitly disallowed (Disallow: /) in robots.txt' };
      }
      return { bot, platform, status: 'Allowed', note: 'Explicitly referenced and not root-blocked' };
    }
    if (wildcard?.disallowRoot && !wildcard.allowRoot) {
      return { bot, platform, status: 'Blocked', note: 'Blocked by User-agent: * Disallow: / rule' };
    }
    return { bot, platform, status: 'Default (Allowed)', note: 'No blocking rule in robots.txt' };
  });
}

function countOccurrences(haystackLower: string, needleLower: string): number {
  if (!needleLower || needleLower.length < 2) return 0;
  const escaped = needleLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isWordLike = /^[a-z0-9\s-]+$/i.test(needleLower);
  const pattern = isWordLike ? `\\b${escaped}\\b` : escaped;
  try {
    const matches = haystackLower.match(new RegExp(pattern, 'gi'));
    return matches ? matches.length : 0;
  } catch {
    return 0;
  }
}

export function analyzeKeywordIntelligence(params: {
  doc: Document;
  res: FetchResponse;
  seo: SeoData;
  onPage: OnPageSeoDetails;
  offPage: OffPageSeoDetails;
  structuredData: SchemaItem[];
  discoveryFiles: DiscoveryFileResult[];
  robotsFullText: string;
}): KeywordIntelligenceReport {
  const { doc, res, seo, onPage, offPage, structuredData, discoveryFiles, robotsFullText } = params;

  const clone = doc.body ? (doc.body.cloneNode(true) as HTMLElement) : null;
  if (clone) {
    clone.querySelectorAll('script, style, noscript, svg, template').forEach((el) => el.remove());
  }
  const visibleText = (clone?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 180_000);
  const visibleLower = visibleText.toLowerCase();
  const words = visibleText.split(/\s+/).filter(Boolean);
  const totalWords = Math.max(1, words.length);
  const first100Lower = words.slice(0, 100).join(' ').toLowerCase();

  const titleLower = seo.title.toLowerCase();
  const titleStartLower = titleLower.slice(0, 35);
  const descLower = seo.metaDescription.toLowerCase();
  const h1Lower = seo.h1s.join(' ').toLowerCase();
  const h2h3Lower = seo.headings
    .filter((h) => h.level === 2 || h.level === 3)
    .map((h) => h.text)
    .join(' ')
    .toLowerCase();

  let slugLower = '';
  try {
    slugLower = decodeURIComponent(new URL(res.finalUrl).pathname)
      .replace(/[-_/]+/g, ' ')
      .toLowerCase();
  } catch {
    slugLower = '';
  }

  const altLower = Array.from(doc.querySelectorAll('img[alt]'))
    .slice(0, 300)
    .map((i) => i.getAttribute('alt') || '')
    .join(' ')
    .toLowerCase();
  const anchorLower = Array.from(doc.querySelectorAll('a[href]'))
    .slice(0, 500)
    .map((a) => a.textContent || '')
    .join(' ')
    .toLowerCase();
  const schemaLower = structuredData.map((s) => s.raw).join(' ').slice(0, 120_000).toLowerCase();

  const listTableLower = Array.from(doc.querySelectorAll('ul, ol, table, dl'))
    .slice(0, 80)
    .map((el) => (el.textContent || '').slice(0, 2000))
    .join(' ')
    .toLowerCase();

  // Question headings & Q&A proximity text for AI Search (GEO/AEO)
  const questionHeadingRegex = /^(what|how|why|when|where|which|who|can|does|is|are|should|best|top|compare|vs)\b|\?/i;
  const questionHeadings = seo.headings.filter((h) => questionHeadingRegex.test(h.text.trim()));
  const qaContextLower = [
    ...questionHeadings.map((h) => h.text),
    ...Array.from(doc.querySelectorAll('details, summary, dt, dd, [itemtype*="FAQPage" i], [itemtype*="Question" i]'))
      .slice(0, 100)
      .map((el) => (el.textContent || '').slice(0, 1000)),
  ]
    .join(' ')
    .toLowerCase();

  // Also check definition-style sentences ("X is ...", "X helps ...")
  const definitionSentencesLower = visibleText
    .slice(0, 60_000)
    .split(/[.!?]+/)
    .filter((s) => s.length >= 25 && s.length <= 260 && /\b(is|are|helps?|allows?|provides?|means?|refers? to)\b/i.test(s))
    .join(' ')
    .toLowerCase();

  // Global AI readiness signals
  const llmsTxtFound = discoveryFiles.some((f) => f.path === '/llms.txt' && f.found);
  const robotsMetaCombined = `${seo.metaRobots} ${seo.xRobotsTag}`.toLowerCase();
  const hasNosnippet = robotsMetaCombined.includes('nosnippet');
  const hasNoaiHint = /\b(noai|noimageai)\b/.test(robotsMetaCombined);
  const hasFaqOrHowToSchema = structuredData.some((s) => /faqpage|howto|qapage/i.test(s.type));
  const hasArticleOrOrgSchema = structuredData.some((s) => /article|blogposting|newsarticle|organization|product|softwareapplication|website/i.test(s.type));
  const hasStructuredListsOrTables = onPage.contentDepth.listCount > 0 || onPage.contentDepth.tableCount > 0;
  const statsMatches = visibleText.match(/\b\d+(?:\.\d+)?%|\$\d[\d,.]*|\b\d{4}\b|\b\d+\s*(?:million|billion|thousand|k|x|ms|seconds?|minutes?|hours?|days?|years?)\b/gi) || [];
  const statsAndFactsCount = statsMatches.length;
  const authorOrDatePresent = Boolean(onPage.eeat.authorDetected || onPage.eeat.publishedDate || onPage.eeat.modifiedDate);
  const outboundAuthorityLinks = offPage.outboundProfile.highTrustTldLinks;

  const aiCrawlers = parseAiCrawlersFromRobots(robotsFullText);
  const blockedSearchAiBots = aiCrawlers.filter(
    (c) => (c.bot === 'OAI-SearchBot' || c.bot === 'PerplexityBot' || c.bot === 'Google-Extended') && c.status === 'Blocked'
  ).length;

  // Candidate keyword collection (manual + auto-extracted from meta/headings/ngrams)
  const candidateMap = new Map<string, ScoredSeoKeyword['type']>();
  const addCandidate = (raw: string, type: ScoredSeoKeyword['type']) => {
    const clean = raw.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!clean || clean.length < 3 || clean.length > 55) return;
    if (/^\d+$/.test(clean)) return;
    if (type !== 'primary' && type !== 'secondary' && EXTRA_STOP_WORDS.has(clean)) return;
    if (!candidateMap.has(clean)) {
      candidateMap.set(clean, type);
    }
  };

  // Manual keywords first (highest priority)
  for (const kw of seo.keywords) {
    addCandidate(kw.keyword, kw.isPrimary ? 'primary' : 'secondary');
  }

  // Extract meaningful phrases from Title & H1
  for (const src of [seo.title, seo.h1s[0] || '']) {
    const parts = src.split(/[|\-–—:•·,/]+/).map((p) => p.trim());
    for (const p of parts) {
      const tokens = p.split(/\s+/).filter((t) => t.replace(/[^a-z0-9]/gi, '').length >= 2);
      if (tokens.length >= 2 && tokens.length <= 3) {
        addCandidate(tokens.join(' ').replace(/[^a-z0-9\s-]/gi, ''), tokens.length === 2 ? 'auto-2gram' : 'auto-3gram');
      }
    }
  }

  // Auto-extracted top n-grams & single terms
  for (const t of seo.topTerms.slice(0, 12)) {
    addCandidate(t.term, 'auto-1gram');
  }
  for (const g of onPage.ngrams.bigrams.slice(0, 10)) {
    addCandidate(g.phrase, 'auto-2gram');
  }
  for (const g of onPage.ngrams.trigrams.slice(0, 8)) {
    addCandidate(g.phrase, 'auto-3gram');
  }

  // Build scored keyword list
  const scored: ScoredSeoKeyword[] = [];

  for (const [kw, type] of candidateMap.entries()) {
    const occurrences = countOccurrences(visibleLower, kw);
    const wordSpan = Math.max(1, kw.split(/\s+/).length);
    const densityPercent = Number((((occurrences * wordSpan) / totalWords) * 100).toFixed(2));

    const inTitle = titleLower.includes(kw);
    const inTitleStart = titleStartLower.includes(kw);
    const inMetaDesc = descLower.includes(kw);
    const inUrl = slugLower.includes(kw);
    const inH1 = h1Lower.includes(kw);
    const inH2H3 = h2h3Lower.includes(kw);
    const inFirst100 = first100Lower.includes(kw);
    const inAlt = altLower.includes(kw);
    const inAnchor = anchorLower.includes(kw);
    const inSchema = schemaLower.includes(kw);
    const inQuestionOrAnswer = qaContextLower.includes(kw) || definitionSentencesLower.includes(kw);
    const inListOrTable = listTableLower.includes(kw);

    // 1. Google Search On-Page Optimization Score (0-100)
    let gScore = 0;
    if (inTitle) gScore += 22;
    if (inTitleStart) gScore += 3;
    if (inH1) gScore += 18;
    if (inUrl) gScore += 12;
    if (inMetaDesc) gScore += 10;
    if (inH2H3) gScore += 10;
    if (inFirst100) gScore += 8;
    if (inAlt) gScore += 5;
    if (inAnchor) gScore += 5;

    if (densityPercent >= 0.4 && densityPercent <= 2.8) gScore += 7;
    else if (occurrences >= 2 && densityPercent < 0.4) gScore += 4;
    else if (densityPercent > 3.5) gScore -= 10; // stuffing penalty

    if (!seo.indexable) gScore = Math.min(gScore, 20);
    gScore = Math.max(0, Math.min(100, Math.round(gScore)));

    // 2. AI Search (GEO / AEO) Citation-Readiness Score (0-100)
    let aScore = 0;
    // Direct answer / Q&A proximity (max 25)
    if (qaContextLower.includes(kw)) aScore += 25;
    else if (definitionSentencesLower.includes(kw)) aScore += 18;
    else if (inFirst100) aScore += 8;

    // Entity & structured data backing (max 20)
    if (inSchema) aScore += 15;
    if (hasFaqOrHowToSchema || hasArticleOrOrgSchema) aScore += 5;

    // Structured semantic headings & lists/tables (max 15)
    if (inH2H3 || inH1) aScore += 8;
    if (inListOrTable) aScore += 7;

    // E-E-A-T & freshness (max 15)
    if (authorOrDatePresent) aScore += 8;
    if (onPage.eeat.scoreSignalsPresent >= 5 || outboundAuthorityLinks > 0) aScore += 7;

    // Natural language & readability (max 15)
    if (densityPercent <= 2.8 && occurrences >= 1) aScore += 8;
    else if (densityPercent > 3.5) aScore -= 8;
    if (seo.readabilityScore >= 50 || seo.wordCount >= 300) aScore += 7;

    // Crawlability & AI discovery (max 10)
    if (seo.indexable && !hasNosnippet && !hasNoaiHint) aScore += 6;
    if (llmsTxtFound) aScore += 2;
    if (blockedSearchAiBots === 0) aScore += 2;
    else aScore -= blockedSearchAiBots * 3;

    if (!seo.indexable || hasNosnippet || hasNoaiHint) aScore = Math.min(aScore, 30);
    aScore = Math.max(0, Math.min(100, Math.round(aScore)));

    // Actionable strength note & tip
    const missingGoogle = [
      !inTitle ? 'Title' : null,
      !inH1 ? 'H1' : null,
      !inMetaDesc ? 'Meta Desc' : null,
      !inUrl ? 'URL' : null,
      !inH2H3 ? 'H2/H3' : null,
      !inFirst100 ? 'First 100w' : null,
    ].filter(Boolean);

    const strengthNote =
      gScore >= 75
        ? 'Strong primary ranking signal across core on-page tags.'
        : gScore >= 55
          ? 'Well supported keyword; add missing placements to push higher.'
          : densityPercent > 3.5
            ? 'Possible keyword stuffing risk (>3.5% density).'
            : 'Supporting or secondary term with partial on-page coverage.';

    const improvementTip = !inTitle
      ? 'Place this keyword naturally in the <title> tag and H1.'
      : !inQuestionOrAnswer
        ? 'Add a clear Q&A heading + concise 30-word answer for AI Overviews.'
        : !inSchema
          ? 'Reflect this topic inside JSON-LD (FAQPage/Article/Product).'
          : missingGoogle.length > 0
            ? `Consider adding to: ${missingGoogle.slice(0, 2).join(', ')}.`
            : 'Maintain natural phrasing and build authoritative external citations.';

    scored.push({
      keyword: kw,
      type,
      occurrences,
      densityPercent,
      intentHint: detectIntent(kw),
      placements: {
        inTitle,
        inTitleStart,
        inMetaDesc,
        inUrl,
        inH1,
        inH2H3,
        inFirst100,
        inAlt,
        inAnchor,
        inSchema,
        inQuestionOrAnswer,
        inListOrTable,
      },
      googleScore: gScore,
      googleTier: scoreToTier(gScore),
      aiScore: aScore,
      aiTier: scoreToTier(aScore),
      strengthNote,
      improvementTip,
      googleSerpUrl: `https://www.google.com/search?q=${encodeURIComponent(kw)}`,
    });
  }

  // Sort by combined Google + AI score (manual primary keywords tie-broken first, then alphabetical)
  scored.sort((a, b) => {
    const aPri = a.type === 'primary' ? 1 : 0;
    const bPri = b.type === 'primary' ? 1 : 0;
    if (aPri !== bPri) return bPri - aPri;
    return (b.googleScore + b.aiScore) - (a.googleScore + a.aiScore) || a.keyword.localeCompare(b.keyword);
  });

  const finalKeywords = scored.slice(0, 35);
  const topGoogleKeywords = [...finalKeywords]
    .sort((a, b) => b.googleScore - a.googleScore || b.aiScore - a.aiScore || a.keyword.localeCompare(b.keyword))
    .slice(0, 8);
  const topAiKeywords = [...finalKeywords]
    .sort((a, b) => b.aiScore - a.aiScore || b.googleScore - a.googleScore || a.keyword.localeCompare(b.keyword))
    .slice(0, 8);

  const avgTop = (arr: ScoredSeoKeyword[], field: 'googleScore' | 'aiScore') => {
    const top = arr.slice(0, 6);
    if (!top.length) return 0;
    return Math.round(top.reduce((sum, item) => sum + item[field], 0) / top.length);
  };

  return {
    overallGoogleKeywordScore: avgTop(topGoogleKeywords, 'googleScore'),
    overallAiSearchScore: avgTop(topAiKeywords, 'aiScore'),
    totalKeywordsAnalyzed: finalKeywords.length,
    strongGoogleCount: finalKeywords.filter((k) => k.googleScore >= 75).length,
    strongAiCount: finalKeywords.filter((k) => k.aiScore >= 75).length,
    stuffingRiskCount: finalKeywords.filter((k) => k.densityPercent > 3.5).length,
    aiReadinessSignals: {
      llmsTxtFound,
      indexable: seo.indexable,
      hasNosnippet,
      hasNoaiHint,
      hasFaqOrHowToSchema,
      hasArticleOrOrgSchema,
      hasQuestionHeadings: questionHeadings.length > 0,
      questionHeadingsCount: questionHeadings.length,
      hasStructuredListsOrTables,
      statsAndFactsCount,
      authorOrDatePresent,
      outboundAuthorityLinks,
    },
    aiCrawlers,
    keywords: finalKeywords,
    topGoogleKeywords,
    topAiKeywords,
    methodologyNote:
      'Google Keyword Score (0–100) measures real on-page ranking signals (Title, H1, URL, Meta Desc, H2/H3, First 100 words, ALT, Anchor, Density). AI Search Score (0–100) measures citation-readiness for Google AI Overviews, ChatGPT Search, Perplexity & Gemini (Direct Q&A answers, JSON-LD entity backing, lists/tables, E-E-A-T freshness, readability, llms.txt & AI crawler access).',
    externalDataNote:
      'Live Google SERP ranking positions (#1–#100), search volume, clicks, impressions, and actual AI Overview citations require Google Search Console or third-party SERP APIs and are never fabricated.',
  };
}
