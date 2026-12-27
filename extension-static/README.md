# Website Analyser Pro — Standalone Chrome Extension (Manifest V3)

**Owner:** [Bikash Ahammed](https://www.linkedin.com/in/bikash-ahammed-b351b7443)  
**Version:** 1.1.0  
**License:** © Bikash Ahammed • Website Analyser Pro

Website Analyser Pro is a standalone, privacy-first Google Chrome Extension that opens its own dedicated dashboard tab and analyzes websites directly over your existing internet connection. It requires **no external backend server, no paid subscription, and no mandatory API key**.

---

## How to Install in Google Chrome (Developer Mode)

1. Download and **extract (unzip)** `website-analyser-pro-extension.zip` to a permanent folder on your computer.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Turn on **Developer mode** using the toggle switch in the top-right corner.
4. Click **Load unpacked**.
5. Select the extracted folder containing `manifest.json`.
6. Pin **Website Analyser Pro** to your toolbar and click the icon to open the full dashboard tab.

---

## Permissions Explanation

This extension requests only the permissions required for real website analysis:

- **`tabs`**: Opens the dedicated `dashboard.html` tab and optionally inspects the URL of the active tab when you click the extension icon.
- **`activeTab` & `scripting`**: Injects `content.js` **only when you explicitly click/run inspection** to read real browser-observed metrics (Navigation Timing, FCP/LCP/CLS where available, computed overflow, form labels, touch targets, and contrast).
- **`storage` & `unlimitedStorage`**: Saves your settings, scan history, and full crawl reports locally on your device using `chrome.storage.local` and `IndexedDB`.
- **`host_permissions` (`http://*/*`, `https://*/*`)**: Allows the background service worker (`background.js`) to perform direct HTTP/HEAD requests for target websites, `robots.txt`, `sitemap.xml`, and broken link checking using your existing internet connection.

**Privacy guarantees:**
- No continuous background scanning or polling.
- No browsing history collection.
- No passwords, cookies, or authentication tokens stored.
- Website data is never uploaded to any external server by default.
- Optional AI SEO Assistant & PageSpeed/CrUX field checks stay disabled until you explicitly add your own API key.

---

## Implemented Modules

1. **Single URL & Multi-Page Website Crawler** (configurable max pages, depth, same-domain lock, include/exclude regex URL patterns, request delay, timeout, retries, active robots.txt `Disallow:` respect, sitemap discovery, duplicate title/description/canonical detection, orphan candidates, failed page report, pause/resume/cancel).
2. **Real 0–100 Scoring Engine** across Overall, SEO Audit, Performance, Security & SSL, Mobile Friendly, Technical SEO, Content Quality, and Website Health — unavailable checks are **never** penalized as failures.
3. **Complete SEO Audit & Content Analyzer** (Title, Meta Description, H1–H6 hierarchy, Canonical, Meta Robots, X-Robots-Tag, Open Graph, Twitter Cards, Hreflang, Pagination, Breadcrumbs, Trailing slash & parameter checks, Descriptive anchor text, Word count, Readability, Text-to-HTML ratio, Keyword density matrix & intent hints).
4. **SEO Optimization Center, Code Generator & Optional AI Assistant** (Critical/High/Medium/Low/Passed prioritization, copyable HTML/JSON-LD fixes, Image ALT & HTML lang snippet generator, Download All Recommendations `.md`, Save Recommendations to Workspace, Mark as Fixed, Recheck URL, and optional BYO-key AI SEO Assistant).
5. **Structured Data Analyzer** (JSON-LD parsing & validation, Microdata & RDFa detection, duplicate detection, property warnings, preview/copy/download JSON-LD).
6. **Speed & Performance Analyzer** (Server/browser response timing waterfall, resource breakdown chart, render-blocking scripts, lazy loading, modern image format ratio, compression/cache/keep-alive/ETag headers, font loading, third-party host count, lab vs field distinction, optional BYO-key PageSpeed/CrUX field check).
7. **Security & SSL Analyzer** (Passive checks: HTTPS, active HTTP→HTTPS redirect probe, mixed content, HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Set-Cookie flags when exposed, insecure form actions).
8. **Hosting, DNS & Domain Analyzer** (Real DNS-over-HTTPS A/AAAA/MX/TXT/NS/CNAME/SOA records + RDAP registration/expiry/registrar lookup + inferred CDN/server headers + full redirect chain + raw headers viewer).
9. **Technology Detector** (CMS, JS frameworks, web server, CDN, analytics, tag managers, ads, payments, CSS frameworks, fonts with detection evidence, confidence, category filter & search).
10. **Broken Links & Internal URL Analyzer** (Internal/external status codes, redirects, 4xx/5xx, timeouts, unverified cross-origin distinction, URL parameter list, crawl depth chart, search/filter/sort, CSV export).
11. **Accessibility & Image SEO Analyzer** (WCAG-oriented automated checks, ALT coverage, missing form labels, empty buttons/links, landmarks, document language, heading hierarchy, image audit with filters, dimensions, srcset, suggested ALT copy).
12. **Competitor Analyzer** (Side-by-side comparison table, chart, and concrete improvement opportunities from real fetched competitor URLs).
13. **Traffic & Backlinks Module** (Honest separation of unavailable vs API-required data — **never** fabricates traffic, backlinks, or DA; includes optional BYO-key PageSpeed/CrUX runner).
14. **Workspace, History & Settings** (Persistent local reports via IndexedDB + `chrome.storage.local`, search, rename, delete, compare past scans, data retention limits, visible dashboard cards toggles, notification toggle, module toggles, export column toggles, theme variants, optional BYO AI key).
15. **Export System** (Real PDF report, CSV export, Broken Links CSV, Copy for Excel TSV, full JSON report, Markdown recommendations bundle).

---

## Known Browser & Chrome Extension Limitations

- **SSL Certificate Chains / Cipher Details**: Browsers do not expose raw TLS certificate expiration dates or cipher suites to `fetch()` inside Chrome extensions. In the extension runtime, those fields are clearly shown as `"Unavailable (browser API limit)"` — never fabricated.
- **Traffic, Organic Keywords & Backlink Counts**: Third-party search indexes (e.g. Ahrefs, Semrush, Moz, Google Search Console) are required for real-world traffic and backlink data. Without an API key, these fields honestly report `"Requires external data"`.
- **Core Web Vitals Field Data**: Real-world CrUX field metrics require an external API key; single browser tests only measure lab observations.
- **Cross-Origin / Anti-Bot Protection**: Websites behind Cloudflare challenges, login walls, CAPTCHAs, or strict rate limits may block automated fetches; these are reported as unverified/blocked rather than broken.
