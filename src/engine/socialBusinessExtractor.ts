import type {
  PromotedBusinessItem,
  SchemaItem,
  SocialBusinessReport,
  SocialLinkDetail,
  SocialLinkZone,
} from './types';

const MAX_BUSINESSES = 5000;
const MAX_BODY_TEXT_SCAN_CHARS = 150_000;
const MAX_JSON_LD_ITEMS = 80;
const MAX_SCRIPTS_TO_SCAN = 150;
const MAX_MICRODATA_NODES = 1500;
const MAX_TABLE_ROWS = 1500;
const MAX_CARD_CANDIDATES = 2500;
const MAX_ANCHOR_CLUSTER_ATTEMPTS = 1500;
const MAX_SIBLING_PARENTS = 800;
const MAX_SIBLING_KIDS_PER_PARENT = 1500;

const SOCIAL_MATCHERS: Array<{ platform: string; regex: RegExp; isMessenger?: boolean }> = [
  { platform: 'WhatsApp', regex: /(?:wa\.me\/|api\.whatsapp\.com\/send|web\.whatsapp\.com\/send|whatsapp:\/\/send)/i, isMessenger: true },
  { platform: 'Viber', regex: /^viber:\/\//i, isMessenger: true },
  { platform: 'Telegram', regex: /(?:t\.me\/|telegram\.me\/)/i, isMessenger: true },
  { platform: 'Facebook', regex: /(?:facebook\.com|fb\.com|m\.facebook\.com)\/(?!sharer|share\.php|dialog|tr\?)/i },
  { platform: 'Instagram', regex: /instagram\.com\/(?!p\/|reel\/|explore\/)/i },
  { platform: 'LinkedIn', regex: /linkedin\.com\/(?:in|company|school|showcase)\//i },
  { platform: 'X / Twitter', regex: /(?:twitter\.com|x\.com)\/(?!intent\/|share|home|search)/i },
  { platform: 'YouTube', regex: /youtube\.com\/(?:@|channel\/|c\/|user\/)|youtu\.be\//i },
  { platform: 'TikTok', regex: /tiktok\.com\/@/i },
  { platform: 'Pinterest', regex: /pinterest\.[a-z.]+\/(?!pin\/create)/i },
  { platform: 'GitHub', regex: /github\.com\/[a-z0-9_-]+/i },
  { platform: 'Reddit', regex: /reddit\.com\/(?:r|u|user)\//i },
  { platform: 'Discord', regex: /discord\.(?:gg|com\/invite)\//i },
  { platform: 'Snapchat', regex: /snapchat\.com\/add\//i },
  { platform: 'Medium', regex: /medium\.com\/@/i },
  { platform: 'Threads', regex: /threads\.net\/@/i },
  { platform: 'Behance', regex: /behance\.net\//i },
  { platform: 'Dribbble', regex: /dribbble\.com\//i },
  { platform: 'Quora', regex: /quora\.com\/profile\//i },
  { platform: 'Vimeo', regex: /vimeo\.com\/[a-z0-9_-]+/i },
];

const BUSINESS_SCHEMA_TYPES =
  /localbusiness|organization|store|restaurant|hotel|medicalbusiness|corporation|professionalservice|financialservice|autodealer|realestateagent|educationalorganization|legalservice|foodestablishment|dentist|hospital|clinic|travelagency|shoppingcenter|service|place|automotivebusiness|homeandconstructionbusiness|healthandbeautybusiness|sportsactivitylocation|lodgingbusiness|entertainmentbusiness/i;

const SITE_HEADER_TOKEN_RE =
  /(?:^|[\s_-])(?:site[-_]?header|page[-_]?header|app[-_]?header|global[-_]?header|main[-_]?header|top[-_]?bar|topbar|navbar|masthead|main[-_]?nav|header[-_]?wrapper|header[-_]?container)(?:$|[\s_-])/i;
const SITE_FOOTER_TOKEN_RE =
  /(?:^|[\s_-])(?:site[-_]?footer|page[-_]?footer|app[-_]?footer|global[-_]?footer|main[-_]?footer|bottom[-_]?bar|colophon|footbar|footer[-_]?wrapper|footer[-_]?container)(?:$|[\s_-])/i;
const CARD_FRAGMENT_CLASS_RE =
  /(?:^|[\s_-])(?:card|panel|box|modal|dialog|popup|tile|listing|member|biz|business|company|vendor|merchant|result|entry|post|article|item|dir|directory|mn|gz|cm|accordion|collapse|widget|profile)[-_]?(?:header|heading|footer|body|content|title|text|img|image|media|actions?|meta|bottom|top|left|right|logo|badge)(?:$|[\s_-])/i;
const CARD_CONTAINER_TOKEN_RE =
  /(?:^|[\s_-])(?:card|panel|listing|member|biz-card|business-card|directory-item|result-item|grid-item|mn-list-item|gz-list-card)(?:$|[\s_-])/i;
const EXACT_HEADER_WORD_RE = /^(?:header|hd|top|masthead|navbar|nav)$/i;
const EXACT_FOOTER_WORD_RE = /^(?:footer|ft|bottom|colophon)$/i;

const GENERIC_NAME_RE =
  /^(home|about|about us|contact|contact us|menu|login|log in|sign in|sign up|register|privacy|privacy policy|terms|terms of service|terms & conditions|follow us|copyright|all rights reserved|search|categories|category|view all|see all|load more|read more|learn more|click here|next|previous|prev|back|submit|skip to content|close|open|share|call now|email us|visit website|visit site|website|view website|official website|directions|map|filter|sort|reset|clear|more info|details|view profile|profile|member since.*)$/i;

const VISIT_SITE_TEXT_RE =
  /^(?:visit\s*(?:web)?site|web\s*site|official\s*site|view\s*website|go\s*to\s*site|company\s*website|open\s*website|homepage|www\.)$/i;
const LEARN_MORE_TEXT_RE =
  /^(?:learn\s*more|more\s*info|view\s*profile|view\s*details|read\s*more|see\s*details|details|full\s*profile|profile)$/i;

const DIRECTORY_PATH_RE =
  /\/(directory|directories|listings?|businesses|business|companies|company|members?|membership|partners?|sponsors?|vendors?|merchants?|clients?|suppliers?|providers?|dealers?|shops?|stores?|yellow-?pages|agencies|clinics|hospitals|doctors|restaurants|hotels|schools|colleges|brands?|explore|browse|catalog|categories|category|find-a-|contractors?|roofer|roofers|roofing)(\/|$|\?)/i;
const PROFILE_PATH_RE =
  /\/(business|biz|listing|listings|company|companies|vendor|merchant|shop|store|supplier|provider|dealer|agency|clinic|hospital|doctor|restaurant|hotel|school|member|members|profile|detail|details|item|place|brand|partner|directory|contractor)\/[^/?#]{2,}/i;
const NON_WEBSITE_EXTERNAL_RE =
  /(?:google\.com\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|maps\.google\.|openstreetmap\.org|w3\.org|schema\.org|fonts\.googleapis\.com|cloudflare\.com|gravatar\.com|apple\.com\/app|play\.google\.com|doubleclick\.net|googlesyndication\.com|googletagmanager\.com|cookiebot\.com|onetrust\.com)/i;

const STREET_LINE_RE =
  /\b\d{1,6}\s+[A-Za-z0-9.'#-]+(?:\s+[A-Za-z0-9.'#-]+){0,5}\s+(?:St|Street|Rd|Road|Dr|Drive|Ave|Avenue|Blvd|Boulevard|Ln|Lane|Ct|Court|Way|Hwy|Highway|Pkwy|Parkway|Cir|Circle|Pl|Place|Loop|Trl|Trail|Sq|Square|Pike|Terr?|Terrace|Fwy|Freeway|Bypass|Suite|Ste|Unit|Plot|House|Sector|Block)\b\.?/i;
const CITY_STATE_ZIP_RE = /\b[A-Za-z][A-Za-z\s.'-]{1,35},\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/;
const INTL_ADDR_RE =
  /(?:address|location|office|road|rd\.?|house|plot|sector|block|street|st\.?|avenue|ave\.?|suite|floor|level)[:\s#\-]+([^|•\n]{8,120})/i;

const PHONE_RE =
  /(?:\+\d{1,3}[\s.-]?)?\(\d{2,5}\)[\s.-]?\d{3,4}[\s.-]?\d{3,5}|(?:\+\d{1,3}[\s.-]?)?\b\d{3,5}[\s.-]\d{3,4}[\s.-]\d{3,5}\b|\+\d{8,14}\b|\b01[3-9]\d{8}\b|\b0\d{2,4}[\s.-]\d{5,8}\b/g;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g;

const BLOCK_TAGS = new Set([
  'DIV', 'P', 'BR', 'LI', 'TR', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'ADDRESS', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'DD', 'DT',
]);

function safeResolveUrl(raw: string, base: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed || /^(javascript:|#|data:|about:|blob:|tel:|mailto:)/i.test(trimmed)) return null;
    if (/^(whatsapp|viber):/i.test(trimmed)) return trimmed;
    const u = new URL(trimmed, base);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

function unwrapRedirectUrl(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    for (const param of ['url', 'u', 'redirect', 'to', 'target', 'dest', 'destination', 'link', 'goto']) {
      const val = u.searchParams.get(param);
      if (val && /^https?:\/\//i.test(val)) return val;
    }
  } catch {
    // ignore
  }
  return urlStr;
}

function detectSocialPlatform(url: string): string | null {
  for (const m of SOCIAL_MATCHERS) {
    if (m.regex.test(url)) return m.platform;
  }
  return null;
}

function extractPhoneFromMessengerUrl(url: string): string | null {
  const waMatch = url.match(/wa\.me\/(\+?\d{7,15})/i);
  if (waMatch) return waMatch[1].startsWith('+') ? waMatch[1] : `+${waMatch[1]}`;
  const paramMatch = url.match(/[?&](?:phone|number)=(\+?\d[\d\s\-()%]{6,20})/i);
  if (paramMatch) {
    const digits = decodeURIComponent(paramMatch[1]).replace(/[^\d+]/g, '');
    if (digits.replace(/\D/g, '').length >= 7) {
      return digits.startsWith('+') ? digits : `+${digits}`;
    }
  }
  return null;
}

function extractHandle(platform: string, url: string): string {
  if (platform === 'WhatsApp' || platform === 'Viber') {
    return extractPhoneFromMessengerUrl(url) || url;
  }
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    if (!parts.length) return u.hostname;
    if (platform === 'LinkedIn' && parts.length >= 2) return `${parts[0]}/${parts[1]}`;
    return parts[0].startsWith('@') ? parts[0] : `@${parts[0]}`;
  } catch {
    return url;
  }
}

function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return null;
  if (/^(?:19|20)\d{2}[\s./-](?:0[1-9]|1[0-2])[\s./-](?:0[1-9]|[12]\d|3[01])$/.test(cleaned)) return null;
  if (/^(\d)\1{6,}$/.test(digits)) return null;
  if (/^(?:1080|1920|1440|1280|768|3840)/.test(digits) && cleaned.includes('x')) return null;
  return cleaned;
}

function extractPhonesFromText(text: string, limit = 50): string[] {
  const found = new Set<string>();
  PHONE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PHONE_RE.exec(text)) !== null) {
    const candidate = m[0].trim();
    const prevChar = m.index > 0 ? text[m.index - 1] : '';
    if (prevChar === '#') continue;
    const norm = normalizePhone(candidate);
    if (norm) found.add(norm);
    if (found.size >= limit) break;
  }
  return Array.from(found);
}

function extractEmailsFromText(text: string, limit = 100): string[] {
  const found = new Set<string>();
  EMAIL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = EMAIL_RE.exec(text)) !== null) {
    const email = m[0].toLowerCase().trim();
    if (/\.(png|jpe?g|webp|gif|svg|css|js|ico|woff2?|ttf|avif)$/i.test(email)) continue;
    if (email.includes('..') || email.length > 90) continue;
    if (/^(example|test|user|name|your-email|email)@example\./i.test(email)) continue;
    found.add(email);
    if (found.size >= limit) break;
  }
  return Array.from(found);
}

function formatSchemaAddress(addr: unknown): string | null {
  if (!addr) return null;
  if (typeof addr === 'string') {
    const clean = addr.replace(/\s+/g, ' ').trim();
    return clean.length >= 5 && clean.length <= 260 ? clean : null;
  }
  if (typeof addr === 'object') {
    const o = addr as Record<string, unknown>;
    const parts = [
      o.streetAddress,
      o.addressLocality,
      o.addressRegion,
      o.postalCode,
      o.addressCountry,
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    if (parts.length > 0) return parts.join(', ');
  }
  return null;
}

function isSameDomainOrSub(urlStr: string, baseHost: string): boolean {
  try {
    const h = new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
    return h === baseHost || h.endsWith(`.${baseHost}`);
  } catch {
    return false;
  }
}

function isLikelyExternalWebsite(urlStr: string, baseHost: string): boolean {
  if (!/^https?:\/\//i.test(urlStr)) return false;
  if (isSameDomainOrSub(urlStr, baseHost)) return false;
  if (detectSocialPlatform(urlStr)) return false;
  if (NON_WEBSITE_EXTERNAL_RE.test(urlStr)) return false;
  return true;
}

function getIdAndClass(el: Element): string {
  const cls = typeof el.className === 'string' ? el.className : '';
  return `${el.id || ''} ${cls}`.trim();
}

function isCardFragment(el: Element): boolean {
  const idClass = getIdAndClass(el);
  return idClass ? CARD_FRAGMENT_CLASS_RE.test(idClass) : false;
}

function cleanBusinessName(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[\d#.\-•|]+\s+/, '')
    .trim();
}

/**
 * Per-page O(1)-cached DOM context to guarantee zero O(N²) traversal or tab freezes on huge directories.
 */
interface PageContext {
  headerRoots: Set<Element>;
  footerRoots: Set<Element>;
  navRoots: Set<Element>;
  linesCache: WeakMap<Element, string[]>;
  chromeCache: WeakMap<Element, boolean>;
  zoneCache: WeakMap<Element, SocialLinkZone>;
  processedCards: Set<Element>;
  processedCardDescendants: WeakMap<Element, boolean>;
}

function buildPageContext(doc: Document): PageContext {
  const headerRoots = new Set<Element>();
  const footerRoots = new Set<Element>();
  const navRoots = new Set<Element>();
  const body = doc.body;

  if (body) {
    // Only inspect semantic tags & elements near the top of the document tree (O(small constant) instead of O(N²))
    const hasCardParent = (el: Element): boolean => {
      let c = el.parentElement;
      let d = 0;
      while (c && c !== body && d < 6) {
        if (c.tagName === 'ARTICLE' || c.tagName === 'LI' || CARD_CONTAINER_TOKEN_RE.test(getIdAndClass(c))) {
          return true;
        }
        c = c.parentElement;
        d++;
      }
      return false;
    };

    doc.querySelectorAll('header, [role="banner"]').forEach((el) => {
      if (!isCardFragment(el) && !hasCardParent(el)) headerRoots.add(el);
    });
    doc.querySelectorAll('footer, [role="contentinfo"]').forEach((el) => {
      if (!isCardFragment(el) && !hasCardParent(el)) footerRoots.add(el);
    });
    doc.querySelectorAll('nav, [role="navigation"]').forEach((el) => {
      if (hasCardParent(el) || el.childElementCount >= 30) return;
      const aria = (el.getAttribute('aria-label') || '').toLowerCase();
      if (aria.includes('pagination') || aria.includes('breadcrumb') || aria.includes('pager')) return;
      if (el.closest('main, article')) return;
      navRoots.add(el);
    });

    // Scan explicit site-level header/footer wrappers at any nesting depth (skipping card fragments & main wrappers)
    const chromeCandidates = doc.querySelectorAll(
      '[id*="footer" i], [class*="footer" i], [class*="colophon" i], [class*="bottom-bar" i], [id*="header" i], [class*="header" i], [class*="topbar" i], [class*="top-bar" i], [class*="navbar" i], [class*="masthead" i]'
    );
    for (let i = 0; i < chromeCandidates.length; i++) {
      const el = chromeCandidates[i];
      if (el.tagName === 'MAIN' || el.tagName === 'ARTICLE' || el.tagName === 'BODY' || el.tagName === 'HTML') continue;
      if (isCardFragment(el) || hasCardParent(el)) continue;
      if (el.children.length > 30) continue;
      const idClass = getIdAndClass(el);
      if (!idClass) continue;
      const tokens = idClass.split(/\s+/);
      const isNearTop = el.parentElement === body || el.parentElement?.parentElement === body || el.parentElement?.parentElement?.parentElement === body;
      if (SITE_FOOTER_TOKEN_RE.test(idClass) || (isNearTop && tokens.some((t) => EXACT_FOOTER_WORD_RE.test(t)))) {
        footerRoots.add(el);
      } else if (SITE_HEADER_TOKEN_RE.test(idClass) || (isNearTop && tokens.some((t) => EXACT_HEADER_WORD_RE.test(t)))) {
        headerRoots.add(el);
      }
    }
  }

  return {
    headerRoots,
    footerRoots,
    navRoots,
    linesCache: new WeakMap(),
    chromeCache: new WeakMap(),
    zoneCache: new WeakMap(),
    processedCards: new Set(),
    processedCardDescendants: new WeakMap(),
  };
}

function getZoneFast(ctx: PageContext, el: Element): SocialLinkZone {
  const cached = ctx.zoneCache.get(el);
  if (cached) return cached;

  let curr: Element | null = el;
  let depth = 0;
  let seenNav = false;
  let result: SocialLinkZone = 'body';

  while (curr && curr.tagName !== 'BODY' && curr.tagName !== 'HTML' && depth < 14) {
    if (ctx.footerRoots.has(curr)) {
      result = 'footer';
      break;
    }
    if (ctx.headerRoots.has(curr)) {
      result = 'header';
      break;
    }
    if (ctx.navRoots.has(curr)) {
      seenNav = true;
    }
    curr = curr.parentElement;
    depth++;
  }

  if (result === 'body' && seenNav) result = 'header';
  ctx.zoneCache.set(el, result);
  return result;
}

function isChromeFast(ctx: PageContext, el: Element): boolean {
  const cached = ctx.chromeCache.get(el);
  if (cached !== undefined) return cached;

  let curr: Element | null = el;
  let depth = 0;
  let inside = false;
  while (curr && curr.tagName !== 'BODY' && curr.tagName !== 'HTML' && depth < 14) {
    if (ctx.headerRoots.has(curr) || ctx.footerRoots.has(curr) || ctx.navRoots.has(curr)) {
      inside = true;
      break;
    }
    curr = curr.parentElement;
    depth++;
  }
  ctx.chromeCache.set(el, inside);
  return inside;
}

function isInsideProcessedCard(ctx: PageContext, el: Element): boolean {
  let curr: Element | null = el;
  let depth = 0;
  while (curr && curr.tagName !== 'BODY' && depth < 8) {
    if (ctx.processedCards.has(curr)) return true;
    curr = curr.parentElement;
    depth++;
  }
  return false;
}

function getReadableLinesCached(ctx: PageContext, el: Element, maxNodes = 250): string[] {
  const cached = ctx.linesCache.get(el);
  if (cached) return cached;

  const parts: string[] = [];
  let visited = 0;
  const walk = (node: Node) => {
    if (visited > maxNodes) return;
    visited++;
    if (node.nodeType === 3) {
      const txt = node.textContent;
      if (txt) parts.push(txt);
      return;
    }
    if (node.nodeType !== 1) return;
    const childEl = node as Element;
    const tag = childEl.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'TEMPLATE') return;
    if (tag === 'BR') {
      parts.push('\n');
      return;
    }
    const isBlock = BLOCK_TAGS.has(tag);
    if (isBlock) parts.push('\n');
    for (let i = 0; i < childEl.childNodes.length && visited <= maxNodes; i++) {
      walk(childEl.childNodes[i]);
    }
    if (isBlock) parts.push('\n');
  };
  walk(el);
  const lines = parts
    .join('')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  ctx.linesCache.set(el, lines);
  return lines;
}

function extractBodySummaryText(body: HTMLElement, maxChars: number): string {
  const parts: string[] = [];
  let total = 0;
  const walk = (node: Node) => {
    if (total >= maxChars) return;
    if (node.nodeType === 3) {
      const t = node.textContent || '';
      if (t.trim()) {
        parts.push(t);
        total += t.length;
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'TEMPLATE') return;
    const isBlock = BLOCK_TAGS.has(tag);
    if (isBlock) parts.push('\n');
    for (let i = 0; i < el.childNodes.length && total < maxChars; i++) {
      walk(el.childNodes[i]);
    }
    if (isBlock) parts.push('\n');
  };
  walk(body);
  return parts.join('').slice(0, maxChars);
}

function extractAddressFromElementAndLines(ctx: PageContext, el: Element, lines: string[]): string | null {
  const explicit = el.querySelector(
    'address, [itemprop="address"], [class*="address" i], [class*="location" i], [class*="addr" i], [class*="street" i], [data-testid*="address" i]'
  );
  if (explicit) {
    const expLines = getReadableLinesCached(ctx, explicit, 60);
    const raw = expLines.join(', ').trim();
    if (raw.length >= 6 && raw.length <= 240 && !/^(map|directions|location|address)$/i.test(raw)) {
      return raw;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (CITY_STATE_ZIP_RE.test(line)) {
      const prev = i > 0 ? lines[i - 1] : '';
      if (
        prev &&
        prev.length >= 4 &&
        prev.length <= 90 &&
        (STREET_LINE_RE.test(prev) || /^\d{1,6}\s+/.test(prev) || /^(?:p\.?\s*o\.?\s*box|po\s+box|suite|ste)\b/i.test(prev))
      ) {
        return `${prev}, ${line}`.slice(0, 220);
      }
      return line.slice(0, 220);
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length >= 8 && line.length <= 140 && STREET_LINE_RE.test(line) && !line.includes('@') && !/^member\s+since/i.test(line)) {
      const next = i + 1 < lines.length ? lines[i + 1] : '';
      if (next && /,\s*[A-Za-z]{2,}\s*\d{4,6}/.test(next)) {
        return `${line}, ${next}`.slice(0, 220);
      }
      return line.slice(0, 220);
    }
  }

  const joined = lines.join(' | ');
  const m = joined.match(INTL_ADDR_RE);
  if (m) {
    const candidate = m[0].replace(/\s+/g, ' ').trim().slice(0, 180);
    if (candidate.length >= 10 && !candidate.includes('@')) return candidate;
  }

  return null;
}

function extractCardName(
  ctx: PageContext,
  el: Element,
  lines: string[],
  websiteUrl: string | null,
  profileUrl: string | null,
  pageHost: string
): string {
  const selectors = [
    '[itemprop="name"]',
    '[class*="card-header" i]',
    '[class*="panel-heading" i]',
    '[class*="panel-header" i]',
    '[class*="listing-header" i]',
    '[class*="member-header" i]',
    '[class*="box-header" i]',
    '[class*="business-name" i]',
    '[class*="company-name" i]',
    '[class*="listing-title" i]',
    '[class*="card-title" i]',
    'h1', 'h2', 'h3', 'h4', 'h5',
    '[class*="title" i]',
    '[class*="name" i]',
    'strong', 'b',
  ];

  for (const sel of selectors) {
    const node = el.querySelector(sel);
    if (!node) continue;
    const nodeLines = getReadableLinesCached(ctx, node, 25);
    const txt = cleanBusinessName(nodeLines[0] || '');
    if (
      txt.length >= 2 &&
      txt.length <= 100 &&
      !GENERIC_NAME_RE.test(txt) &&
      !txt.includes('@') &&
      !CITY_STATE_ZIP_RE.test(txt) &&
      !/^\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}$/.test(txt)
    ) {
      return txt;
    }
  }

  for (const line of lines.slice(0, 3)) {
    const cleaned = cleanBusinessName(line);
    if (
      cleaned.length >= 3 &&
      cleaned.length <= 90 &&
      !GENERIC_NAME_RE.test(cleaned) &&
      !cleaned.includes('@') &&
      !CITY_STATE_ZIP_RE.test(cleaned) &&
      !STREET_LINE_RE.test(cleaned) &&
      !/^member\s+since/i.test(cleaned) &&
      !/^\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}$/.test(cleaned)
    ) {
      return cleaned;
    }
  }

  if (el.tagName === 'TR') {
    const firstCell = el.querySelector('td');
    const txt = cleanBusinessName(firstCell?.textContent || '');
    if (txt.length >= 2 && txt.length <= 90 && !GENERIC_NAME_RE.test(txt)) return txt;
  }

  if (websiteUrl) {
    try {
      const h = new URL(websiteUrl).hostname.replace(/^www\./, '');
      if (h !== pageHost) return h;
    } catch {
      // ignore
    }
  }
  if (profileUrl) {
    try {
      const seg = new URL(profileUrl).pathname.split('/').filter(Boolean).pop() || '';
      const humanized = seg.replace(/[-_]+/g, ' ').replace(/\b\d+\b/g, '').trim();
      if (humanized.length >= 3 && humanized.length <= 80) {
        return humanized.replace(/\b\w/g, (c) => c.toUpperCase());
      }
    } catch {
      // ignore
    }
  }
  return '';
}

function extractBusinessFromElement(
  ctx: PageContext,
  el: Element,
  pageUrl: string,
  baseHost: string,
  source: PromotedBusinessItem['source']
): Omit<PromotedBusinessItem, 'id'> | null {
  if (ctx.processedCards.has(el)) return null;
  if (el.childElementCount > 45) return null;

  const lines = getReadableLinesCached(ctx, el, 220);
  if (lines.length === 0) return null;
  const fullText = lines.join('\n');
  if (fullText.length < 10 || fullText.length > 2400) return null;

  // Reject wrapper elements containing many businesses
  const phones = extractPhonesFromText(fullText, 6);
  if (phones.length > 3) return null;

  let websiteUrl: string | null = null;
  let profileUrl: string | null = null;
  const cardSocials: Array<{ platform: string; url: string }> = [];
  let telPhone: string | null = null;
  let mailEmail: string | null = null;

  const links = el.querySelectorAll('a[href], [data-href], [data-url]');
  for (let i = 0; i < links.length && i < 40; i++) {
    const a = links[i];
    const rawHref = a.getAttribute('href') || a.getAttribute('data-href') || a.getAttribute('data-url') || '';
    if (!rawHref) continue;

    if (/^tel:/i.test(rawHref)) {
      if (!telPhone) {
        telPhone = normalizePhone(decodeURIComponent(rawHref.replace(/^tel:/i, '').split(/[;?]/)[0]));
      }
      continue;
    }
    if (/^mailto:/i.test(rawHref)) {
      if (!mailEmail) {
        mailEmail = decodeURIComponent(rawHref.replace(/^mailto:/i, '').split('?')[0]).trim().toLowerCase();
      }
      continue;
    }

    const resolvedRaw = safeResolveUrl(rawHref, pageUrl);
    if (!resolvedRaw) continue;
    const resolved = unwrapRedirectUrl(resolvedRaw);
    const plat = detectSocialPlatform(resolved);
    if (plat) {
      if (!cardSocials.some((s) => s.url === resolved)) {
        cardSocials.push({ platform: plat, url: resolved });
      }
      continue;
    }

    const anchorText = (a.textContent || a.getAttribute('title') || a.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ')
      .trim();
    const isVisitSiteAnchor = VISIT_SITE_TEXT_RE.test(anchorText);
    const isLearnMoreAnchor = LEARN_MORE_TEXT_RE.test(anchorText);

    if (isLikelyExternalWebsite(resolved, baseHost)) {
      if (!websiteUrl || isVisitSiteAnchor) websiteUrl = resolved;
    } else if (isVisitSiteAnchor && !websiteUrl && /^https?:\/\//i.test(resolvedRaw)) {
      websiteUrl = resolvedRaw;
    } else if (isSameDomainOrSub(resolvedRaw, baseHost) && (isLearnMoreAnchor || PROFILE_PATH_RE.test(resolvedRaw))) {
      if (!profileUrl) profileUrl = resolvedRaw;
    }
  }

  const cardPhone = telPhone || phones[0] || null;
  const emailRaw = mailEmail || extractEmailsFromText(fullText, 3)[0] || null;
  const validEmail = emailRaw && emailRaw.includes('@') && !emailRaw.includes('..') ? emailRaw : null;
  const cardAddress = extractAddressFromElementAndLines(ctx, el, lines);

  if (!websiteUrl) {
    const urlMatch = fullText.match(/(?:https?:\/\/|www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,;|)]*)?/i);
    if (urlMatch) {
      const candidate = safeResolveUrl(urlMatch[0].startsWith('http') ? urlMatch[0] : `https://${urlMatch[0]}`, pageUrl);
      if (candidate && isLikelyExternalWebsite(candidate, baseHost)) websiteUrl = candidate;
    }
  }

  if (!websiteUrl && !cardPhone && !validEmail && !cardAddress && cardSocials.length === 0) return null;

  const name = extractCardName(ctx, el, lines, websiteUrl, profileUrl, baseHost);
  if (!name || name.length < 2 || name.length > 120) return null;
  if (GENERIC_NAME_RE.test(name)) return null;

  let category: string | null = null;
  const memberSince = fullText.match(/member\s+since[:\s]+(\d{4})/i);
  if (memberSince) {
    category = `Member Since ${memberSince[1]}`;
  } else {
    const catEl = el.querySelector('[class*="category" i], [class*="tag" i], [class*="badge" i]');
    const catRaw = catEl ? (catEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (catRaw && catRaw.length >= 2 && catRaw.length <= 50 && catRaw !== name) {
      category = catRaw;
    }
  }

  ctx.processedCards.add(el);
  return {
    name,
    websiteUrl,
    profileUrl,
    phone: cardPhone,
    email: validEmail,
    address: cardAddress,
    category,
    socialLinks: cardSocials.slice(0, 6),
    source,
    foundOnPage: pageUrl,
  };
}

function extractBusinessesFromJsonTree(
  root: unknown,
  pageUrl: string,
  baseHost: string,
  source: PromotedBusinessItem['source'],
  onBusiness: (biz: Omit<PromotedBusinessItem, 'id'>) => void,
  onSocial: (platform: string, url: string, phone: string | null) => void,
  onPhone: (p: string) => void,
  onEmail: (e: string) => void,
  onAddr: (a: string) => void
): void {
  const stack: Array<{ val: unknown; depth: number }> = [{ val: root, depth: 0 }];
  let visited = 0;
  const MAX_VISITED = 20000;
  const MAX_DEPTH = 12;

  const pickString = (obj: Record<string, unknown>, keys: string[]): string | null => {
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    }
    return null;
  };

  while (stack.length > 0 && visited < MAX_VISITED) {
    const { val, depth } = stack.pop()!;
    if (!val || typeof val !== 'object' || depth > MAX_DEPTH) continue;
    visited++;

    if (Array.isArray(val)) {
      for (let i = val.length - 1; i >= 0; i--) {
        if (val[i] && typeof val[i] === 'object') {
          stack.push({ val: val[i], depth: depth + 1 });
        }
      }
      continue;
    }

    const obj = val as Record<string, unknown>;
    const rawName = pickString(obj, [
      'business_name', 'businessName', 'company_name', 'companyName', 'listing_name', 'listingName',
      'shop_name', 'shopName', 'store_name', 'storeName', 'vendor_name', 'vendorName',
      'merchant_name', 'merchantName', 'org_name', 'organization', 'company', 'name', 'title',
    ]);
    const rawPhone = pickString(obj, [
      'phone', 'phone_number', 'phoneNumber', 'telephone', 'tel', 'mobile',
      'contact_number', 'contactNumber', 'contact_phone', 'contactPhone', 'hotline', 'whatsapp',
    ]);
    const rawEmail = pickString(obj, [
      'email', 'email_address', 'emailAddress', 'mail', 'e_mail', 'contact_email', 'contactEmail',
    ]);
    const rawWebsite = pickString(obj, [
      'website', 'website_url', 'websiteUrl', 'web_url', 'webUrl', 'site_url', 'siteUrl',
      'company_website', 'external_url', 'homepage', 'url',
    ]);
    const rawAddr = obj.address ?? obj.full_address ?? obj.fullAddress ?? obj.street_address ?? obj.location ?? obj.office_address;
    const formattedAddr = formatSchemaAddress(rawAddr);
    const phone = rawPhone ? normalizePhone(rawPhone) : null;
    const emailCandidate = rawEmail ? rawEmail.replace(/^mailto:/i, '').trim().toLowerCase() : null;
    const email = emailCandidate && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate) ? emailCandidate : null;

    let websiteUrl: string | null = null;
    let profileUrl: string | null = null;
    if (rawWebsite) {
      const resolved = safeResolveUrl(
        rawWebsite.startsWith('http') || rawWebsite.startsWith('/') ? rawWebsite : `https://${rawWebsite}`,
        pageUrl
      );
      if (resolved) {
        if (isLikelyExternalWebsite(resolved, baseHost)) {
          websiteUrl = resolved;
        } else if (isSameDomainOrSub(resolved, baseHost) && PROFILE_PATH_RE.test(resolved)) {
          profileUrl = resolved;
        }
      }
    }

    const bizSocials: Array<{ platform: string; url: string }> = [];
    const socialKeys = ['facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'tiktok', 'whatsapp_url', 'website'];
    for (const sk of socialKeys) {
      const sv = obj[sk];
      if (typeof sv !== 'string' || !sv.trim()) continue;
      const resolved = safeResolveUrl(sv, pageUrl);
      if (!resolved) continue;
      const plat = detectSocialPlatform(resolved);
      if (plat) {
        bizSocials.push({ platform: plat, url: resolved });
        onSocial(plat, resolved, extractPhoneFromMessengerUrl(resolved) || phone);
      }
    }
    const sameAs = Array.isArray(obj.sameAs) ? obj.sameAs : typeof obj.sameAs === 'string' ? [obj.sameAs] : [];
    for (const sa of sameAs) {
      if (typeof sa !== 'string') continue;
      const plat = detectSocialPlatform(sa);
      if (plat) {
        bizSocials.push({ platform: plat, url: sa });
        onSocial(plat, sa, extractPhoneFromMessengerUrl(sa) || phone);
      }
    }

    const rawType = Array.isArray(obj['@type']) ? obj['@type'].join(', ') : String(obj['@type'] || '');
    const isSchemaBiz = Boolean(rawType && BUSINESS_SCHEMA_TYPES.test(rawType));
    const hasRichContact = Boolean(phone || email || websiteUrl || (formattedAddr && formattedAddr.length >= 10) || bizSocials.length > 0);
    const hasBusinessKey =
      'business_name' in obj || 'businessName' in obj || 'company_name' in obj || 'companyName' in obj ||
      'listing_name' in obj || 'phone' in obj || 'telephone' in obj || 'email' in obj ||
      'website' in obj || 'website_url' in obj || 'streetAddress' in obj;

    if (
      rawName &&
      rawName.length >= 2 &&
      rawName.length <= 120 &&
      !GENERIC_NAME_RE.test(rawName) &&
      hasRichContact &&
      (isSchemaBiz || hasBusinessKey || Boolean(phone && email) || Boolean(phone && formattedAddr))
    ) {
      if (phone) onPhone(phone);
      if (email) onEmail(email);
      if (formattedAddr) onAddr(formattedAddr);

      const category =
        (isSchemaBiz ? rawType : null) ||
        pickString(obj, ['category', 'category_name', 'categoryName', 'industry', 'sector', 'type']);

      onBusiness({
        name: rawName,
        websiteUrl,
        profileUrl,
        phone,
        email,
        address: formattedAddr,
        category: category && category.length <= 60 ? category : null,
        socialLinks: bizSocials.slice(0, 6),
        source: isSchemaBiz ? 'JSON-LD' : source,
        foundOnPage: pageUrl,
      });
    }

    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') stack.push({ val: v, depth: depth + 1 });
    }
  }
}

function extractAssignedJsonBlocks(scriptText: string): unknown[] {
  const results: unknown[] = [];
  const patterns = [
    /window\.__(?:INITIAL_STATE|NEXT_DATA|NUXT|PRELOADED_STATE|DATA|APP_STATE|APOLLO_STATE)__\s*=\s*/gi,
    /(?:var|let|const)\s+(?:businesses|listings|companies|directory|items|results|stores|vendors|members|data)\s*=\s*/gi,
  ];

  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(scriptText)) !== null) {
      const start = m.index + m[0].length;
      const firstChar = scriptText[start];
      if (firstChar !== '{' && firstChar !== '[') continue;
      const endChar = firstChar === '{' ? '}' : ']';

      let depth = 0;
      let inString = false;
      let quoteChar = '';
      let escaped = false;
      let endIdx = -1;
      const maxScan = Math.min(scriptText.length, start + 1_000_000);

      for (let i = start; i < maxScan; i++) {
        const ch = scriptText[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === quoteChar) inString = false;
          continue;
        }
        if (ch === '"' || ch === "'") {
          inString = true;
          quoteChar = ch;
        } else if (ch === firstChar) depth++;
        else if (ch === endChar) {
          depth--;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }

      if (endIdx > start) {
        try {
          results.push(JSON.parse(scriptText.slice(start, endIdx)));
        } catch {
          // ignore non-strict JS literals safely
        }
      }
      if (results.length >= 4) return results;
    }
  }
  return results;
}

function detectPaginationAndDirectoryLinks(
  allAnchors: NodeListOf<Element>,
  pageUrl: string,
  baseHost: string
): { paginationUrls: string[]; directoryCandidateUrls: string[] } {
  const paginationSet = new Set<string>();
  const dirSet = new Set<string>();

  for (let i = 0; i < allAnchors.length; i++) {
    const a = allAnchors[i];
    const resolved = safeResolveUrl(a.getAttribute('href') || '', pageUrl);
    if (!resolved || !isSameDomainOrSub(resolved, baseHost)) continue;
    if (resolved === pageUrl) continue;
    if (/\.(pdf|zip|png|jpe?g|webp|gif|svg|css|js|xml|json)$/i.test(resolved)) continue;

    const rel = (a.getAttribute('rel') || '').toLowerCase();
    const isPageParam = /[?&](?:page|p|pg|pageno|start|offset)=\d+/i.test(resolved) || /\/page\/\d+(?:\/|$)/i.test(resolved);
    if (rel.includes('next') || isPageParam) {
      paginationSet.add(resolved);
    } else if (paginationSet.size < 100) {
      const txt = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (/^(next|next page|›|»|load more|more results)$/i.test(txt)) {
        paginationSet.add(resolved);
      }
    }
    if (dirSet.size < 40 && DIRECTORY_PATH_RE.test(resolved)) {
      dirSet.add(resolved);
    }
  }

  return {
    paginationUrls: Array.from(paginationSet).slice(0, 100),
    directoryCandidateUrls: Array.from(dirSet).slice(0, 40),
  };
}

function detectSpaWarning(doc: Document, totalBusinessesFound: number): string | null {
  const body = doc.body;
  if (!body || totalBusinessesFound > 0) return null;
  const hasRootMount = Boolean(doc.querySelector('#root, #app, #__next, #__nuxt, [data-reactroot], app-root'));
  if (hasRootMount) {
    const sampleText = extractBodySummaryText(body, 600).replace(/\s+/g, ' ').trim();
    if (sampleText.length < 350) {
      return 'This page appears to be a JavaScript-rendered (SPA) shell — listings load dynamically in the browser after scripts run, so static HTML fetch could not see them. Try opening the directory URL directly in Chrome with the Website Analyser Pro Extension.';
    }
  }
  return null;
}

export interface PageExtractionInput {
  doc: Document;
  pageUrl: string;
  domain: string;
  structuredData: SchemaItem[];
  metaTwitterSite?: string;
  rawHtml?: string;
}

function buildBusinessDedupeKeys(biz: Omit<PromotedBusinessItem, 'id'>): string[] {
  const keys: string[] = [];
  const normName = biz.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 60);
  const hostKey = biz.websiteUrl
    ? (() => {
        try {
          return new URL(biz.websiteUrl).hostname.replace(/^www\./, '').toLowerCase();
        } catch {
          return biz.websiteUrl.toLowerCase();
        }
      })()
    : '';
  const digits = (biz.phone || '').replace(/\D/g, '');
  const email = (biz.email || '').toLowerCase().trim();

  if (normName && hostKey) keys.push(`nh:${normName}|${hostKey}`);
  if (normName && digits.length >= 7) keys.push(`np:${normName}|${digits}`);
  if (normName && email) keys.push(`ne:${normName}|${email}`);
  if (normName && biz.profileUrl) keys.push(`nu:${normName}|${biz.profileUrl.replace(/\/$/, '').toLowerCase()}`);
  if (normName && biz.address) keys.push(`na:${normName}|${biz.address.toLowerCase().slice(0, 40)}`);
  if (keys.length === 0 && normName) keys.push(`n:${normName}`);
  return keys;
}

function buildSummaryFromLinks(socialLinks: SocialLinkDetail[]) {
  const headerSocialLinks = socialLinks.filter((s) => s.zone === 'header');
  const footerSocialLinks = socialLinks.filter((s) => s.zone === 'footer');
  const bodySocialLinks = socialLinks.filter((s) => s.zone !== 'header' && s.zone !== 'footer');

  const countByPlatform = new Map<string, number>();
  for (const s of socialLinks) {
    countByPlatform.set(s.platform, (countByPlatform.get(s.platform) || 0) + 1);
  }
  const platformsSummary = Array.from(countByPlatform.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([platform, count]) => ({ platform, count }));

  return { headerSocialLinks, footerSocialLinks, bodySocialLinks, platformsSummary };
}

export function extractSocialAndBusinessesFromPages(pages: PageExtractionInput[]): SocialBusinessReport {
  const socialLinks: SocialLinkDetail[] = [];
  const seenSocialKeys = new Set<string>();
  const phonesSet = new Set<string>();
  const whatsappSet = new Set<string>();
  const emailsSet = new Set<string>();
  const addressesSet = new Set<string>();
  const businesses: PromotedBusinessItem[] = [];
  const bizIndexByKey = new Map<string, number>();
  const paginationSet = new Set<string>();
  const directorySet = new Set<string>();

  const addSocial = (item: SocialLinkDetail) => {
    const key = `${item.zone}:${item.platform}:${item.url.replace(/\/$/, '').toLowerCase()}`;
    if (seenSocialKeys.has(key)) return;
    seenSocialKeys.add(key);
    socialLinks.push(item);
    if (item.platform === 'WhatsApp' && item.phone) {
      whatsappSet.add(item.phone);
      phonesSet.add(item.phone);
    }
  };

  const addBusiness = (biz: Omit<PromotedBusinessItem, 'id'>) => {
    const cleanName = cleanBusinessName(biz.name);
    if (cleanName.length < 2 || cleanName.length > 120) return;
    if (GENERIC_NAME_RE.test(cleanName)) return;
    if (!biz.websiteUrl && !biz.phone && !biz.email && !biz.address && biz.socialLinks.length === 0) return;

    const normalized: Omit<PromotedBusinessItem, 'id'> = { ...biz, name: cleanName };
    const keys = buildBusinessDedupeKeys(normalized);

    for (const k of keys) {
      const existingIdx = bizIndexByKey.get(k);
      if (existingIdx !== undefined) {
        const ex = businesses[existingIdx];
        if (!ex.websiteUrl && normalized.websiteUrl) ex.websiteUrl = normalized.websiteUrl;
        if (!ex.profileUrl && normalized.profileUrl) ex.profileUrl = normalized.profileUrl;
        if (!ex.phone && normalized.phone) ex.phone = normalized.phone;
        if (!ex.email && normalized.email) ex.email = normalized.email;
        if (!ex.address && normalized.address) ex.address = normalized.address;
        if (!ex.category && normalized.category) ex.category = normalized.category;
        for (const sl of normalized.socialLinks) {
          if (!ex.socialLinks.some((es) => es.url === sl.url)) ex.socialLinks.push(sl);
        }
        return;
      }
    }

    if (businesses.length >= MAX_BUSINESSES) return;
    const newIdx = businesses.length;
    businesses.push({ id: `biz_${newIdx + 1}`, ...normalized });
    for (const k of keys) bizIndexByKey.set(k, newIdx);

    if (normalized.phone && phonesSet.size < 2000) phonesSet.add(normalized.phone);
    if (normalized.email && emailsSet.size < 2000) emailsSet.add(normalized.email);
    if (normalized.address && addressesSet.size < 2000) addressesSet.add(normalized.address);
  };

  for (const page of pages) {
    const { doc, pageUrl, domain, structuredData, metaTwitterSite } = page;
    const baseHost = domain.replace(/^www\./, '').toLowerCase();
    const ctx = buildPageContext(doc);
    const allAnchors = doc.querySelectorAll('a[href]');

    const { paginationUrls, directoryCandidateUrls } = detectPaginationAndDirectoryLinks(allAnchors, pageUrl, baseHost);
    paginationUrls.forEach((u) => paginationSet.add(u));
    directoryCandidateUrls.forEach((u) => directorySet.add(u));

    // 1. Single fast pass over all <a> links for tel:, mailto:, and zoned social media links
    for (let i = 0; i < allAnchors.length; i++) {
      const a = allAnchors[i];
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref) continue;

      if (/^tel:/i.test(rawHref)) {
        const norm = normalizePhone(decodeURIComponent(rawHref.replace(/^tel:/i, '').split(/[;?]/)[0]));
        if (norm && phonesSet.size < 2000) phonesSet.add(norm);
        continue;
      }
      if (/^mailto:/i.test(rawHref)) {
        const email = decodeURIComponent(rawHref.replace(/^mailto:/i, '').split('?')[0]).trim().toLowerCase();
        if (email && email.includes('@') && !email.includes('..') && emailsSet.size < 2000) emailsSet.add(email);
        continue;
      }

      const resolved = safeResolveUrl(rawHref, pageUrl);
      if (!resolved) continue;
      const platform = detectSocialPlatform(resolved);
      if (!platform) continue;

      const zone = getZoneFast(ctx, a);
      let associatedPhone = extractPhoneFromMessengerUrl(resolved);
      if (!associatedPhone && a.parentElement && a.parentElement.childElementCount <= 6) {
        const parentTel = a.parentElement.querySelector('a[href^="tel:" i]');
        if (parentTel) {
          associatedPhone = normalizePhone(
            decodeURIComponent((parentTel.getAttribute('href') || '').replace(/^tel:/i, ''))
          );
        } else {
          const pText = (a.parentElement.textContent || '').trim();
          if (pText.length < 180) {
            const nearby = extractPhonesFromText(pText, 2);
            if (nearby.length === 1) associatedPhone = nearby[0];
          }
        }
      }

      const anchorText =
        (a.textContent || '').replace(/\s+/g, ' ').trim() ||
        a.getAttribute('aria-label') ||
        a.getAttribute('title') ||
        '';
      addSocial({
        platform,
        url: resolved,
        handle: extractHandle(platform, resolved),
        phone: associatedPhone,
        anchorText: anchorText.slice(0, 80),
        source: 'link',
        zone,
        foundOnPage: pageUrl,
      });
    }

    if (metaTwitterSite && metaTwitterSite.startsWith('@')) {
      addSocial({
        platform: 'X / Twitter',
        url: `https://x.com/${metaTwitterSite.slice(1)}`,
        handle: metaTwitterSite,
        phone: null,
        anchorText: 'twitter:site meta tag',
        source: 'meta',
        zone: 'meta',
        foundOnPage: pageUrl,
      });
    }

    // 2. Bounded body summary text scan (never stalls on multi-MB HTML!)
    if (doc.body) {
      const summaryText = extractBodySummaryText(doc.body, MAX_BODY_TEXT_SCAN_CHARS);
      extractPhonesFromText(summaryText, 80).forEach((p) => phonesSet.add(p));
      extractEmailsFromText(summaryText, 80).forEach((e) => emailsSet.add(e));
    }

    doc.querySelectorAll('address, [itemprop="address"]').forEach((el) => {
      if (addressesSet.size >= 500 || el.childElementCount > 12) return;
      const txt = getReadableLinesCached(ctx, el, 30).join(', ').trim();
      if (txt.length >= 8 && txt.length <= 240) addressesSet.add(txt);
    });

    // 3. Strategy 1: JSON-LD structured data (deterministic cap)
    const jsonLdLimit = Math.min(structuredData.length, MAX_JSON_LD_ITEMS);
    for (let sIdx = 0; sIdx < jsonLdLimit; sIdx++) {
      const s = structuredData[sIdx];
      if (s.format !== 'JSON-LD' || !s.valid) continue;
      try {
        extractBusinessesFromJsonTree(
          JSON.parse(s.raw),
          pageUrl,
          baseHost,
          'JSON-LD',
          addBusiness,
          (plat, url, ph) =>
            addSocial({
              platform: plat,
              url,
              handle: extractHandle(plat, url),
              phone: ph,
              anchorText: 'JSON-LD sameAs',
              source: 'schema',
              zone: 'schema',
              foundOnPage: pageUrl,
            }),
          (p) => phonesSet.add(p),
          (e) => emailsSet.add(e),
          (a) => addressesSet.add(a)
        );
      } catch {
        // ignore invalid json-ld
      }
    }

    // 4. Strategy 2: Embedded JSON scripts (safe JSON.parse only, deterministic cap)
    {
      const scripts = doc.querySelectorAll('script');
      const scriptLimit = Math.min(scripts.length, MAX_SCRIPTS_TO_SCAN);
      for (let i = 0; i < scriptLimit; i++) {
        const sc = scripts[i];
        const type = (sc.getAttribute('type') || '').toLowerCase();
        const id = (sc.getAttribute('id') || '').toLowerCase();
        if (type === 'application/ld+json') continue;
        const content = sc.textContent || '';
        if (!content || content.length < 30 || content.length > 2_500_000) continue;

        const isJsonScript =
          type === 'application/json' || id === '__next_data__' || id === '__nuxt_data__' || id.includes('initial');
        const parsedBlocks: unknown[] = [];
        if (isJsonScript) {
          try {
            parsedBlocks.push(JSON.parse(content));
          } catch {
            // ignore
          }
        } else if (
          /__(?:INITIAL_STATE|NEXT_DATA|NUXT|PRELOADED_STATE|DATA|APP_STATE|APOLLO_STATE)__|business|listing|company|directory/i.test(
            content.slice(0, 2000)
          )
        ) {
          parsedBlocks.push(...extractAssignedJsonBlocks(content));
        }

        for (const block of parsedBlocks) {
          extractBusinessesFromJsonTree(
            block,
            pageUrl,
            baseHost,
            'Embedded JSON',
            addBusiness,
            (plat, url, ph) =>
              addSocial({
                platform: plat,
                url,
                handle: extractHandle(plat, url),
                phone: ph,
                anchorText: 'Embedded JSON social',
                source: 'schema',
                zone: 'schema',
                foundOnPage: pageUrl,
              }),
            (p) => phonesSet.add(p),
            (e) => emailsSet.add(e),
            (a) => addressesSet.add(a)
          );
        }
      }
    }

    // 5. Strategy 3: Microdata businesses (deterministic cap)
    {
      const microNodes = doc.querySelectorAll('[itemscope][itemtype]');
      const microLimit = Math.min(microNodes.length, MAX_MICRODATA_NODES);
      for (let i = 0; i < microLimit; i++) {
        const el = microNodes[i];
        const itemtype = el.getAttribute('itemtype') || '';
        if (!BUSINESS_SCHEMA_TYPES.test(itemtype)) continue;
        const name = cleanBusinessName(el.querySelector('[itemprop="name"]')?.textContent || '');
        const phone = normalizePhone(el.querySelector('[itemprop="telephone"]')?.textContent || '');
        const emailRaw = (
          el.querySelector('[itemprop="email"]')?.textContent ||
          el.querySelector('a[href^="mailto:" i]')?.getAttribute('href')?.replace(/^mailto:/i, '') ||
          ''
        )
          .trim()
          .toLowerCase();
        const email = emailRaw && emailRaw.includes('@') ? emailRaw : null;
        const addrEl = el.querySelector('[itemprop="address"]');
        const resolvedAddr = addrEl ? getReadableLinesCached(ctx, addrEl, 30).join(', ').trim() : null;
        const urlEl = el.querySelector('[itemprop="url"]')?.getAttribute('href') || el.querySelector('a[href^="http"]')?.getAttribute('href') || '';
        const resolvedUrl = urlEl ? safeResolveUrl(urlEl, pageUrl) : null;
        const websiteUrl = resolvedUrl && isLikelyExternalWebsite(resolvedUrl, baseHost) ? resolvedUrl : null;
        const profileUrl = resolvedUrl && isSameDomainOrSub(resolvedUrl, baseHost) ? resolvedUrl : null;
        if (name) {
          ctx.processedCards.add(el);
          addBusiness({
            name,
            websiteUrl,
            profileUrl,
            phone,
            email,
            address: resolvedAddr && resolvedAddr.length <= 240 ? resolvedAddr : null,
            category: itemtype.split('/').pop() || 'Business',
            socialLinks: [],
            source: 'Microdata',
            foundOnPage: pageUrl,
          });
        }
      }
    }

    // 6. Strategy 4: HTML Table Rows (deterministic cap)
    {
      const rows = doc.querySelectorAll('table tr');
      let tableAttempts = 0;
      for (let i = 0; i < rows.length && tableAttempts < MAX_TABLE_ROWS && businesses.length < MAX_BUSINESSES; i++) {
        const tr = rows[i];
        if (tr.childElementCount < 2 || tr.childElementCount > 20) continue;
        if (isChromeFast(ctx, tr) || isInsideProcessedCard(ctx, tr)) continue;
        tableAttempts++;
        const biz = extractBusinessFromElement(ctx, tr, pageUrl, baseHost, 'Directory Row');
        if (biz) addBusiness(biz);
      }
    }

    // 7. Strategy 5: Explicit Card Selectors (skips fragments & oversized containers, deterministic cap)
    {
      const cardSelector = [
        'article',
        '[role="listitem"]',
        '[class*="partner" i]',
        '[class*="sponsor" i]',
        '[class*="vendor" i]',
        '[class*="business" i]',
        '[class*="listing" i]',
        '[class*="merchant" i]',
        '[class*="company" i]',
        '[class*="member" i]',
        '[class*="directory" i]',
        '[class*="client" i]',
        '[class*="store" i]',
        '[class*="shop" i]',
        '[class*="dealer" i]',
        '[class*="agency" i]',
        '[class*="supplier" i]',
        '[class*="provider" i]',
        '[class*="result" i]',
        '[class*="contractor" i]',
        '[class*="panel" i]',
        '[class*="card" i]',
        '[class*="entry" i]',
        '[class*="item" i]',
      ].join(',');

      const cards = doc.querySelectorAll(cardSelector);
      let cardAttempts = 0;
      for (let i = 0; i < cards.length && cardAttempts < MAX_CARD_CANDIDATES && businesses.length < MAX_BUSINESSES; i++) {
        const el = cards[i];
        if (el.childElementCount === 0 || el.childElementCount > 45) continue;
        if (isCardFragment(el)) continue;
        if (isChromeFast(ctx, el) || isInsideProcessedCard(ctx, el)) continue;
        cardAttempts++;
        const biz = extractBusinessFromElement(ctx, el, pageUrl, baseHost, 'HTML Card');
        if (biz) addBusiness(biz);
      }
    }

    // 8. Strategy 6: Anchor-Upward Contact & "Visit Site" / "Learn More" Clustering (deterministic cap)
    {
      const visitedContainers = new Set<Element>();
      let clusterAttempts = 0;
      for (let i = 0; i < allAnchors.length && clusterAttempts < MAX_ANCHOR_CLUSTER_ATTEMPTS && businesses.length < MAX_BUSINESSES; i++) {
        const a = allAnchors[i];
        if (isChromeFast(ctx, a) || isInsideProcessedCard(ctx, a)) continue;

        const rawHref = a.getAttribute('href') || '';
        const anchorText = (a.textContent || a.getAttribute('title') || a.getAttribute('aria-label') || '')
          .replace(/\s+/g, ' ')
          .trim();
        const isTelOrMail = /^(tel:|mailto:)/i.test(rawHref) || /wa\.me/i.test(rawHref);
        const isVisitOrLearn = VISIT_SITE_TEXT_RE.test(anchorText) || LEARN_MORE_TEXT_RE.test(anchorText);

        if (!isTelOrMail && !isVisitOrLearn) {
          const resolved = safeResolveUrl(rawHref, pageUrl);
          if (!resolved || !isLikelyExternalWebsite(unwrapRedirectUrl(resolved), baseHost)) continue;
        }

        let best: Element | null = null;
        let curr: Element | null = a.parentElement;
        for (let d = 0; d < 6 && curr && curr.tagName !== 'BODY' && curr.tagName !== 'MAIN'; d++) {
          if (ctx.headerRoots.has(curr) || ctx.footerRoots.has(curr)) break;
          if (curr.childElementCount > 45) break;
          if (isCardFragment(curr)) {
            curr = curr.parentElement;
            continue;
          }
          if (visitedContainers.has(curr)) {
            best = null;
            break;
          }
          const tLines = getReadableLinesCached(ctx, curr, 180);
          const joined = tLines.join('\n');
          if (joined.length > 2400) break;
          const phoneCount = extractPhonesFromText(joined, 4).length;
          if (phoneCount > 3) break;
          if (joined.length >= 18) best = curr;
          curr = curr.parentElement;
        }

        if (!best || visitedContainers.has(best) || ctx.processedCards.has(best)) continue;
        visitedContainers.add(best);
        clusterAttempts++;
        const biz = extractBusinessFromElement(ctx, best, pageUrl, baseHost, 'Contact Cluster');
        if (biz) addBusiness(biz);
      }
    }

    // 9. Strategy 7: Repeating Visual Sibling Cards (deterministic sample + cap)
    if (doc.body) {
      const parents = doc.body.querySelectorAll('div, ul, ol, section, main, tbody, td');
      let parentChecks = 0;
      for (let i = 0; i < parents.length && parentChecks < MAX_SIBLING_PARENTS && businesses.length < MAX_BUSINESSES; i++) {
        const parent = parents[i];
        const kidCount = parent.children.length;
        if (kidCount < 2 || kidCount > 3000) continue;
        if (isChromeFast(ctx, parent) || isInsideProcessedCard(ctx, parent)) continue;
        parentChecks++;

        // Fast sample check on first 4 element children — skip non-directory containers in 0.01ms!
        let sampleSignals = 0;
        const sampleLimit = Math.min(kidCount, 4);
        for (let s = 0; s < sampleLimit; s++) {
          const kid = parent.children[s];
          if (kid.childElementCount > 45 || isCardFragment(kid) || ctx.processedCards.has(kid)) continue;
          const txt = getReadableLinesCached(ctx, kid, 120).join('\n');
          if (txt.length < 20 || txt.length > 2400) continue;
          if (
            CITY_STATE_ZIP_RE.test(txt) ||
            extractPhonesFromText(txt, 2).length > 0 ||
            /member\s+since[:\s]+\d{4}/i.test(txt) ||
            /visit\s*(?:web)?site/i.test(txt)
          ) {
            sampleSignals++;
          }
        }
        if (sampleSignals < 2) continue;

        const kidLimit = Math.min(kidCount, MAX_SIBLING_KIDS_PER_PARENT);
        for (let k = 0; k < kidLimit && businesses.length < MAX_BUSINESSES; k++) {
          const card = parent.children[k];
          if (card.childElementCount > 45 || isCardFragment(card) || ctx.processedCards.has(card)) continue;
          const biz = extractBusinessFromElement(ctx, card, pageUrl, baseHost, 'HTML Card');
          if (biz) addBusiness(biz);
        }
      }
    }
  }

  const { headerSocialLinks, footerSocialLinks, bodySocialLinks, platformsSummary } = buildSummaryFromLinks(socialLinks);
  const spaWarning = pages.length > 0 ? detectSpaWarning(pages[0].doc, businesses.length) : null;

  return {
    socialLinks,
    headerSocialLinks,
    footerSocialLinks,
    bodySocialLinks,
    platformsSummary,
    phones: Array.from(phonesSet).sort((a, b) => a.localeCompare(b)),
    whatsappNumbers: Array.from(whatsappSet).sort((a, b) => a.localeCompare(b)),
    emails: Array.from(emailsSet).sort((a, b) => a.localeCompare(b)),
    addresses: Array.from(addressesSet).sort((a, b) => a.localeCompare(b)),
    promotedBusinesses: businesses.slice(0, MAX_BUSINESSES),
    pagesScannedForContacts: pages.length,
    paginationUrls: Array.from(paginationSet).sort((a, b) => a.localeCompare(b)).slice(0, 100),
    directoryCandidateUrls: Array.from(directorySet).sort((a, b) => a.localeCompare(b)).slice(0, 40),
    spaWarning,
    notes: [
      'Only real, publicly visible social media links, phone numbers, emails, addresses, and promoted business listings detected in HTML, JSON-LD, Microdata, or embedded JSON are displayed.',
      'Header and Footer social media links are separated automatically based on site-level <header>, <nav>, and <footer> elements (card-level footers stay under Page Body / Business Cards).',
      'For large directories split across multiple pages, use the Deep Directory Scan inside the Promoted Businesses tab to crawl pagination and listing pages.',
    ],
  };
}

export function mergeSocialBusinessReports(
  existing: SocialBusinessReport,
  incoming: SocialBusinessReport
): SocialBusinessReport {
  const socialLinks = [...existing.socialLinks];
  const seenSocial = new Set(
    socialLinks.map((s) => `${s.zone || 'body'}:${s.platform}:${s.url.replace(/\/$/, '').toLowerCase()}`)
  );
  for (const s of incoming.socialLinks) {
    const key = `${s.zone || 'body'}:${s.platform}:${s.url.replace(/\/$/, '').toLowerCase()}`;
    if (!seenSocial.has(key)) {
      seenSocial.add(key);
      socialLinks.push(s);
    }
  }

  const businesses: PromotedBusinessItem[] = existing.promotedBusinesses.map((b) => ({
    ...b,
    socialLinks: [...b.socialLinks],
  }));
  const bizIndexByKey = new Map<string, number>();
  businesses.forEach((b, idx) => {
    for (const k of buildBusinessDedupeKeys(b)) bizIndexByKey.set(k, idx);
  });

  for (const inc of incoming.promotedBusinesses) {
    const keys = buildBusinessDedupeKeys(inc);
    let merged = false;
    for (const k of keys) {
      const idx = bizIndexByKey.get(k);
      if (idx !== undefined) {
        const ex = businesses[idx];
        if (!ex.websiteUrl && inc.websiteUrl) ex.websiteUrl = inc.websiteUrl;
        if (!ex.profileUrl && inc.profileUrl) ex.profileUrl = inc.profileUrl;
        if (!ex.phone && inc.phone) ex.phone = inc.phone;
        if (!ex.email && inc.email) ex.email = inc.email;
        if (!ex.address && inc.address) ex.address = inc.address;
        if (!ex.category && inc.category) ex.category = inc.category;
        for (const sl of inc.socialLinks) {
          if (!ex.socialLinks.some((es) => es.url === sl.url)) ex.socialLinks.push(sl);
        }
        merged = true;
        break;
      }
    }
    if (!merged && businesses.length < MAX_BUSINESSES) {
      const newIdx = businesses.length;
      businesses.push({ ...inc, id: `biz_${newIdx + 1}`, socialLinks: [...inc.socialLinks] });
      for (const k of keys) bizIndexByKey.set(k, newIdx);
    }
  }

  const phones = Array.from(new Set([...existing.phones, ...incoming.phones]))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 2000);
  const whatsappNumbers = Array.from(new Set([...existing.whatsappNumbers, ...incoming.whatsappNumbers])).sort((a, b) =>
    a.localeCompare(b)
  );
  const emails = Array.from(new Set([...existing.emails, ...incoming.emails]))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 2000);
  const addresses = Array.from(new Set([...existing.addresses, ...incoming.addresses]))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 2000);
  const paginationUrls = Array.from(
    new Set([...(existing.paginationUrls || []), ...(incoming.paginationUrls || [])])
  )
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 150);
  const directoryCandidateUrls = Array.from(
    new Set([...(existing.directoryCandidateUrls || []), ...(incoming.directoryCandidateUrls || [])])
  )
    .sort((a, b) => a.localeCompare(b))
    .slice(0, 60);

  const { headerSocialLinks, footerSocialLinks, bodySocialLinks, platformsSummary } = buildSummaryFromLinks(socialLinks);

  return {
    socialLinks,
    headerSocialLinks,
    footerSocialLinks,
    bodySocialLinks,
    platformsSummary,
    phones,
    whatsappNumbers,
    emails,
    addresses,
    promotedBusinesses: businesses,
    pagesScannedForContacts: existing.pagesScannedForContacts + incoming.pagesScannedForContacts,
    paginationUrls,
    directoryCandidateUrls,
    spaWarning: businesses.length > 0 ? null : incoming.spaWarning || existing.spaWarning || null,
    notes: existing.notes,
  };
}
