export type CheckStatus = 'pass' | 'warning' | 'fail' | 'unavailable';
export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low' | 'passed';
export type RuntimeMode = 'chrome-extension' | 'web-demo';

export interface RedirectHop {
  url: string;
  status: number;
  location: string;
}

export interface TimingMetrics {
  dnsMs: number | null;
  connectMs: number | null;
  ttfbMs: number | null;
  totalMs: number | null;
}

export interface SslInfo {
  authorized: boolean;
  authorizationError: string | null;
  protocol: string | null;
  cipher: string | null;
  subject: string | null;
  issuer: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  serialNumber: string | null;
  fingerprint256: string | null;
}

export interface FetchResponse {
  ok: boolean;
  url: string;
  finalUrl: string;
  status: number;
  statusText?: string;
  headers: Record<string, string>;
  redirectChain: RedirectHop[];
  body: string;
  byteLength: number;
  truncated?: boolean;
  contentType?: string;
  timing: TimingMetrics;
  ssl: SslInfo | null;
  error?: string;
  source: string;
}

export interface DnsRecord {
  name: string;
  type: string;
  ttl: number | null;
  data: string;
}

export interface DnsResult {
  ok: boolean;
  domain: string;
  records: Record<string, DnsRecord[]>;
  provider?: string;
  error?: string;
}

export interface RdapResult {
  ok: boolean;
  domain?: string;
  registrar?: string | null;
  created?: string | null;
  expires?: string | null;
  updated?: string | null;
  nameservers?: string[];
  status?: string[];
  source?: string;
  error?: string;
}

export interface LiveTabTelemetry {
  url: string;
  navigation: {
    dnsMs: number;
    connectMs: number;
    ttfbMs: number;
    domContentLoadedMs: number;
    loadEventMs: number;
    transferSize: number;
    decodedBodySize: number;
  } | null;
  fcpMs: number | null;
  lcpMs: number | null;
  cls: number | null;
  resources: {
    count: number;
    scriptBytes: number;
    styleBytes: number;
    imageBytes: number;
    fontBytes: number;
    totalTransferBytes: number;
    totalDecodedBytes: number;
    thirdPartyCount: number;
  };
  mobile: {
    viewportWidth: number;
    scrollWidth: number;
    horizontalOverflow: boolean;
    smallTouchTargets: number;
  };
  accessibility: {
    bodyContrast: number;
    formInputs: number;
    missingLabels: number;
  };
}

export interface AuditCheck {
  id: string;
  category:
    | 'seo'
    | 'offpage'
    | 'technical'
    | 'performance'
    | 'security'
    | 'mobile'
    | 'content'
    | 'accessibility';
  label: string;
  status: CheckStatus;
  value: string;
  recommended: string;
  charCount?: number;
  description: string;
  solution?: string;
  codeExample?: string;
  weight?: number;
  source?: 'browser' | 'server' | 'inferred';
}

export interface CategoryScore {
  id:
    | 'overall'
    | 'seo'
    | 'performance'
    | 'security'
    | 'mobile'
    | 'technical'
    | 'content'
    | 'health';
  label: string;
  score: number | null;
  passed: number;
  warnings: number;
  failed: number;
  unavailable: number;
}

export interface ActionItem {
  id: string;
  title: string;
  priority: PriorityLevel;
  category: string;
  currentCondition: string;
  whyItMatters: string;
  solution: string;
  steps: string[];
  codeExample?: string;
  fixed: boolean;
  recheckable: boolean;
}

export interface SchemaItem {
  format: 'JSON-LD' | 'Microdata' | 'RDFa';
  type: string;
  valid: boolean;
  raw: string;
  missingRecommended: string[];
  warnings: string[];
  duplicate?: boolean;
}

export interface ImageAuditItem {
  src: string;
  alt: string | null;
  isEmptyAlt: boolean;
  width: string | null;
  height: string | null;
  loading: string | null;
  format: string;
  hasSrcset: boolean;
  suggestedAlt: string;
}

export interface LinkAuditItem {
  url: string;
  text: string;
  isInternal: boolean;
  rel: string;
  sourcePage: string;
  status: number | null;
  finalUrl: string | null;
  redirected: boolean;
  verdict: 'ok' | 'redirect' | 'broken' | 'timeout' | 'unverified' | 'unchecked';
  error?: string;
  hasParams: boolean;
}

export interface TechDetection {
  name: string;
  category: string;
  confidence: 'high' | 'medium' | 'low';
  evidence: string;
}

export interface KeywordAnalysis {
  keyword: string;
  isPrimary: boolean;
  inTitle: boolean;
  inUrl?: boolean;
  inMetaDesc: boolean;
  inH1: boolean;
  inH2: boolean;
  inFirst100?: boolean;
  inAlt?: boolean;
  inAnchor?: boolean;
  occurrences: number;
  densityPercent: number;
  distribution: string;
  intentHint: string;
}

export interface ScoredSeoKeyword {
  keyword: string;
  type: 'primary' | 'secondary' | 'auto-1gram' | 'auto-2gram' | 'auto-3gram';
  occurrences: number;
  densityPercent: number;
  intentHint: string;
  placements: {
    inTitle: boolean;
    inTitleStart: boolean;
    inMetaDesc: boolean;
    inUrl: boolean;
    inH1: boolean;
    inH2H3: boolean;
    inFirst100: boolean;
    inAlt: boolean;
    inAnchor: boolean;
    inSchema: boolean;
    inQuestionOrAnswer: boolean;
    inListOrTable: boolean;
  };
  googleScore: number; // 0-100 on-page ranking-readiness score
  googleTier: 'Strong' | 'Good' | 'Fair' | 'Weak';
  aiScore: number; // 0-100 AI Search (GEO/AEO) citation-readiness score
  aiTier: 'Strong' | 'Good' | 'Fair' | 'Weak';
  strengthNote: string;
  improvementTip: string;
  googleSerpUrl: string;
}

export interface AiCrawlerAccess {
  bot: string;
  platform: string;
  status: 'Allowed' | 'Blocked' | 'Default (Allowed)';
  note: string;
}

export interface KeywordIntelligenceReport {
  overallGoogleKeywordScore: number;
  overallAiSearchScore: number;
  totalKeywordsAnalyzed: number;
  strongGoogleCount: number;
  strongAiCount: number;
  stuffingRiskCount: number;
  aiReadinessSignals: {
    llmsTxtFound: boolean;
    indexable: boolean;
    hasNosnippet: boolean;
    hasNoaiHint: boolean;
    hasFaqOrHowToSchema: boolean;
    hasArticleOrOrgSchema: boolean;
    hasQuestionHeadings: boolean;
    questionHeadingsCount: number;
    hasStructuredListsOrTables: boolean;
    statsAndFactsCount: number;
    authorOrDatePresent: boolean;
    outboundAuthorityLinks: number;
  };
  aiCrawlers: AiCrawlerAccess[];
  keywords: ScoredSeoKeyword[];
  topGoogleKeywords: ScoredSeoKeyword[];
  topAiKeywords: ScoredSeoKeyword[];
  methodologyNote: string;
  externalDataNote: string;
}

export interface MetaTagEntry {
  attr: 'name' | 'property' | 'http-equiv' | 'charset';
  key: string;
  value: string;
}

export interface NgramEntry {
  phrase: string;
  count: number;
  densityPercent: number;
}

export interface OnPageSeoDetails {
  serp: {
    titlePxEstimate: number;
    titleTruncated: boolean;
    descPxEstimate: number;
    descTruncated: boolean;
    breadcrumbPath: string;
  };
  urlAudit: {
    length: number;
    pathDepth: number;
    slug: string;
    isClean: boolean;
    hasUppercase: boolean;
    hasUnderscores: boolean;
    hasSpacesOrEncoded: boolean;
    canonicalStatus: 'self-referencing' | 'different' | 'missing' | 'relative';
    isHttps: boolean;
    issues: string[];
  };
  robotsDirectives: {
    noindex: boolean;
    nofollow: boolean;
    noarchive: boolean;
    nosnippet: boolean;
    noimageindex: boolean;
    maxImagePreview: string | null;
  };
  metaInventory: MetaTagEntry[];
  headingCounts: { h1: number; h2: number; h3: number; h4: number; h5: number; h6: number };
  contentDepth: {
    uniqueWords: number;
    sentenceCount: number;
    avgWordsPerSentence: number;
    avgWordsPerParagraph: number;
    readingTimeMinutes: number;
    listCount: number;
    tableCount: number;
    blockquoteCount: number;
    emphasisCount: number;
    iframeCount: number;
    videoCount: number;
    articleCount: number;
  };
  ngrams: {
    bigrams: NgramEntry[];
    trigrams: NgramEntry[];
  };
  linkArchitecture: {
    total: number;
    internal: number;
    external: number;
    dofollow: number;
    nofollow: number;
    sponsored: number;
    ugc: number;
    targetBlankUnsafe: number;
    emptyAnchors: number;
    imageAnchors: number;
    genericAnchors: number;
    duplicateLinks: number;
    topAnchors: Array<{ text: string; count: number; isInternal: boolean }>;
    topInternalPaths: Array<{ path: string; count: number }>;
  };
  eeat: {
    authorDetected: string | null;
    publishedDate: string | null;
    modifiedDate: string | null;
    hasContactLink: boolean;
    hasAboutLink: boolean;
    hasPrivacyLink: boolean;
    hasTermsLink: boolean;
    hasEditorialOrDisclaimer: boolean;
    hasCookiePolicyLink: boolean;
    hasEmailOrPhone: boolean;
    hasAddressMarkup: boolean;
    hasFaqHint: boolean;
    hasCopyrightNotice: boolean;
    scoreSignalsPresent: number;
    scoreSignalsTotal: number;
  };
}

export interface ExternalDomainSummary {
  domain: string;
  count: number;
  dofollowCount: number;
  nofollowCount: number;
  sponsoredCount: number;
  ugcCount: number;
  isHighTrustTld: boolean;
  isInsecureHttp: boolean;
  sampleAnchor: string;
}

export interface SocialProfileLink {
  platform: string;
  url: string;
  source: 'link' | 'meta' | 'schema';
}

export interface DiscoveryFileResult {
  path: string;
  url: string;
  found: boolean;
  status: number;
  preview: string;
}

export interface OffPageSeoDetails {
  outboundProfile: {
    totalExternalLinks: number;
    uniqueExternalDomains: number;
    dofollowExternal: number;
    nofollowExternal: number;
    sponsoredExternal: number;
    ugcExternal: number;
    highTrustTldLinks: number;
    insecureHttpLinks: number;
    topExternalDomains: ExternalDomainSummary[];
  };
  socialProfiles: SocialProfileLink[];
  sameAsUrls: string[];
  relMeLinks: string[];
  verifications: Array<{ provider: string; key: string; present: boolean }>;
  feeds: Array<{ type: string; href: string; title: string }>;
  hasOpenSearch: boolean;
  hasWebManifest: boolean;
  crossDomainCanonical: string | null;
  discoveryFiles: DiscoveryFileResult[];
  emailTrust: {
    hasMx: boolean;
    mxCount: number;
    hasSpf: boolean;
    spfRecord: string | null;
    hasDmarc: boolean;
    dmarcRecord: string | null;
    hasCaa: boolean;
  };
  domainAuthoritySignals: {
    domainAgeYears: number | null;
    domainAgeLabel: string;
    registrar: string | null;
    registrationStatuses: string[];
    hasOrganizationSchema: boolean;
    hasReviewOrRatingSchema: boolean;
  };
  externalDataRequired: Array<{
    metric: string;
    status: 'Requires external data';
    reason: string;
  }>;
  researchLinks: Array<{
    label: string;
    category: 'Backlinks' | 'Index' | 'Authority' | 'Performance' | 'Archive' | 'Security';
    url: string;
  }>;
}

export interface HeadingNode {
  level: number;
  text: string;
}

export interface CrawlPageSummary {
  url: string;
  depth: number;
  status: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  h1Count: number;
  h1Text: string;
  canonical: string;
  wordCount: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  internalLinksCount: number;
  externalLinksCount: number;
  ttfbMs: number | null;
  byteLength: number;
  indexable: boolean;
  issues: string[];
  error?: string;
}

export interface HostingSignals {
  hostingProvider: string;
  webServer: string;
  cdn: string;
  reverseProxy: string;
  dnsProvider: string;
  serverTech: string;
  ipAddresses: string[];
  notes: string[];
}

export interface SeoData {
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  h1s: string[];
  headings: HeadingNode[];
  canonical: string;
  metaRobots: string;
  xRobotsTag: string;
  htmlLang: string;
  charset: string;
  viewport: string;
  favicon: string;
  openGraph: Record<string, string>;
  twitterCard: Record<string, string>;
  hreflang: Array<{ lang: string; href: string }>;
  breadcrumbsDetected: boolean;
  paginationLinks: { prev: string | null; next: string | null };
  trailingSlashConsistent: boolean;
  hasUrlParams: boolean;
  indexable: boolean;
  wordCount: number;
  paragraphCount: number;
  readabilityScore: number;
  readabilityLabel: string;
  textToHtmlRatio: number;
  thinContent: boolean;
  topTerms: Array<{ term: string; count: number }>;
  keywords: KeywordAnalysis[];
  genericAnchorsCount?: number;
  robotsTxt: {
    found: boolean;
    status: number;
    allowsRoot: boolean | null;
    sitemaps: string[];
    disallowPaths?: string[];
    contentPreview: string;
  };
  sitemapXml: {
    found: boolean;
    url: string;
    status: number;
    urlCount: number;
    sampleUrls: string[];
  };
}

export interface PerformanceData {
  timing: TimingMetrics;
  htmlBytes: number;
  htmlKb: number;
  scriptsCount: number;
  renderBlockingScripts: number;
  stylesheetsCount: number;
  imagesCount: number;
  lazyImagesCount: number;
  modernImageFormatCount: number;
  fontsCount: number;
  thirdPartyHosts: string[];
  compression: string | null;
  cacheControl: string | null;
  etag: string | null;
  keepAlive: string | null;
  httpVersionHint: string | null;
  liveTelemetry: LiveTabTelemetry | null;
  dataKind: 'lab-single-session' | 'http-probe-only';
}

export interface MobileData {
  hasViewport: boolean;
  viewportContent: string;
  hasDeviceWidth: boolean;
  blocksZoom: boolean;
  responsiveImagesCount: number;
  totalImagesCount: number;
  hasAppleTouchIcon: boolean;
  mediaQueryHint: boolean;
  liveOverflow: boolean | null;
  smallTouchTargets: number | null;
}

export interface SecurityData {
  isHttps: boolean;
  httpRedirectsToHttps: boolean | null;
  ssl: SslInfo | null;
  sslSourceNote: string;
  mixedContentUrls: string[];
  headers: {
    hsts: string | null;
    csp: string | null;
    xFrameOptions: string | null;
    xContentTypeOptions: string | null;
    referrerPolicy: string | null;
    permissionsPolicy: string | null;
    coop: string | null;
    corp: string | null;
  };
  setCookiePresent: boolean;
  setCookieFlags: { secure: boolean; httpOnly: boolean; sameSite: boolean } | null;
  insecureFormActions: string[];
}

export interface AccessibilityData {
  hasLang: boolean;
  hasTitle: boolean;
  imagesTotal: number;
  imagesMissingAlt: number;
  imagesEmptyAlt: number;
  formInputsTotal: number;
  formInputsMissingLabel: number;
  emptyButtons: number;
  emptyLinks: number;
  headingSkips: number;
  landmarks: string[];
  ariaElementsCount: number;
  bodyContrast: number | null;
}

export type SocialLinkZone = 'header' | 'footer' | 'body' | 'meta' | 'schema';

export interface SocialLinkDetail {
  platform: string;
  url: string;
  handle: string;
  phone: string | null;
  anchorText: string;
  source: 'link' | 'meta' | 'schema';
  zone: SocialLinkZone;
  foundOnPage: string;
}

export interface PromotedBusinessItem {
  id: string;
  name: string;
  websiteUrl: string | null;
  profileUrl?: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  category: string | null;
  socialLinks: Array<{ platform: string; url: string }>;
  source: 'JSON-LD' | 'Microdata' | 'Embedded JSON' | 'HTML Card' | 'Directory Row' | 'Contact Cluster';
  foundOnPage: string;
}

export interface SocialBusinessReport {
  socialLinks: SocialLinkDetail[];
  headerSocialLinks?: SocialLinkDetail[];
  footerSocialLinks?: SocialLinkDetail[];
  bodySocialLinks?: SocialLinkDetail[];
  platformsSummary: Array<{ platform: string; count: number }>;
  phones: string[];
  whatsappNumbers: string[];
  emails: string[];
  addresses: string[];
  promotedBusinesses: PromotedBusinessItem[];
  pagesScannedForContacts: number;
  paginationUrls?: string[];
  directoryCandidateUrls?: string[];
  spaWarning?: string | null;
  notes: string[];
}

export interface AnalysisReport {
  id: string;
  name: string;
  createdAt: string;
  runtimeMode: RuntimeMode;
  scanMode: 'single' | 'crawl';
  targetUrl: string;
  finalUrl: string;
  domain: string;
  protocol: string;
  statusCode: number;
  redirectChain: RedirectHop[];
  responseHeaders: Record<string, string>;
  scores: Record<CategoryScore['id'], CategoryScore>;
  checks: AuditCheck[];
  actions: ActionItem[];
  seo: SeoData;
  onPage?: OnPageSeoDetails;
  offPage?: OffPageSeoDetails;
  keywordIntelligence?: KeywordIntelligenceReport;
  socialAndBusinesses?: SocialBusinessReport;
  structuredData: SchemaItem[];
  performance: PerformanceData;
  mobile: MobileData;
  security: SecurityData;
  accessibility: AccessibilityData;
  dns: DnsResult;
  rdap: RdapResult;
  hosting: HostingSignals;
  technologies: TechDetection[];
  images: ImageAuditItem[];
  links: LinkAuditItem[];
  crawlPages: CrawlPageSummary[];
  crawlStats: {
    pagesAnalyzed: number;
    pagesFailed: number;
    requestsCompleted: number;
    bytesTransferred: number;
    durationMs: number;
    duplicateTitles: Array<{ value: string; urls: string[] }>;
    duplicateDescriptions: Array<{ value: string; urls: string[] }>;
    canonicalConflicts: Array<{ url: string; canonical: string }>;
    orphanCandidates: string[];
  };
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
  competitors: AnalysisReport[];
  scoringMethodology: string;
  limitations: string[];
}

export interface CrawlSettings {
  maxPages: number;
  maxDepth: number;
  sameDomainOnly: boolean;
  includePattern: string;
  excludePattern: string;
  delayMs: number;
  timeoutMs: number;
  retries: number;
  discoverSitemap: boolean;
  respectRobots: boolean;
  checkLinksLimit: number;
  primaryKeyword: string;
  secondaryKeywords: string;
}

export interface AppSettings {
  themeVariant: 'midnight' | 'nebula' | 'emerald';
  defaultScanMode: 'single' | 'crawl';
  crawl: CrawlSettings;
  enabledModules: {
    dns: boolean;
    rdap: boolean;
    brokenLinks: boolean;
    structuredData: boolean;
    accessibility: boolean;
    technologies: boolean;
    security: boolean;
  };
  exportColumns: {
    status: boolean;
    value: boolean;
    recommended: boolean;
    description: boolean;
    solution: boolean;
  };
  visibleCards: Record<CategoryScore['id'], boolean>;
  dataRetentionLimit: number;
  notificationsEnabled: boolean;
  aiAssistant: {
    enabled: boolean;
    provider: 'gemini' | 'openai-compatible';
    endpoint: string;
    apiKey: string;
    model: string;
  };
  trafficApis: {
    cruxApiKey: string;
    pageSpeedApiKey: string;
    openPageRankApiKey?: string;
    backlinksNote: string;
  };
}

export interface ScanProgress {
  phase: string;
  pagesDone: number;
  pagesTotal: number;
  requestsCompleted: number;
  errorsCount: number;
  bytesTransferred: number;
  currentUrl: string;
  paused: boolean;
  cancelled: boolean;
  percent: number;
}
