/**
 * Website Analyser Pro — On-Demand Passive Content Script
 * Runs ONLY when explicitly invoked by the user via chrome.scripting.executeScript.
 * Never collects browsing history, passwords, cookies, or auth tokens.
 */
(() => {
  try {
    const nav = performance.getEntriesByType('navigation')[0];
    const paints = performance.getEntriesByType('paint');
    const resources = performance.getEntriesByType('resource');

    const fcpEntry = paints.find((p) => p.name === 'first-contentful-paint');
    let lcp = null;
    try {
      const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
      if (lcpEntries.length > 0) {
        lcp = Math.round(lcpEntries[lcpEntries.length - 1].startTime);
      }
    } catch {
      lcp = null;
    }

    let cls = null;
    try {
      const layoutEntries = performance.getEntriesByType('layout-shift');
      if (layoutEntries.length > 0) {
        cls = Number(
          layoutEntries
            .filter((e) => !e.hadRecentInput)
            .reduce((sum, e) => sum + (e.value || 0), 0)
            .toFixed(4)
        );
      }
    } catch {
      cls = null;
    }

    const resSummary = {
      count: resources.length,
      scriptBytes: 0,
      styleBytes: 0,
      imageBytes: 0,
      fontBytes: 0,
      totalTransferBytes: 0,
      totalDecodedBytes: 0,
      thirdPartyCount: 0,
    };

    const currentHost = location.hostname;
    for (const r of resources) {
      const transfer = r.transferSize || 0;
      const decoded = r.decodedBodySize || 0;
      resSummary.totalTransferBytes += transfer;
      resSummary.totalDecodedBytes += decoded;
      if (r.initiatorType === 'script') resSummary.scriptBytes += decoded || transfer;
      else if (r.initiatorType === 'link' || r.initiatorType === 'css') resSummary.styleBytes += decoded || transfer;
      else if (r.initiatorType === 'img') resSummary.imageBytes += decoded || transfer;
      else if (r.initiatorType === 'font' || /\.(woff2?|ttf|otf)(\?|$)/i.test(r.name)) resSummary.fontBytes += decoded || transfer;
      try {
        if (new URL(r.name).hostname !== currentHost) resSummary.thirdPartyCount++;
      } catch {
        // ignore invalid URL
      }
    }

    // Horizontal overflow check
    const horizontalOverflow = document.documentElement.scrollWidth > window.innerWidth + 2;

    // Small touch targets check (< 40x40 visible buttons/links)
    const interactive = Array.from(document.querySelectorAll('a, button, input[type="submit"], input[type="button"]')).slice(0, 120);
    let smallTouchTargets = 0;
    for (const el of interactive) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < 32 || rect.height < 32)) {
        smallTouchTargets++;
      }
    }

    // Color contrast sample on visible headings and body paragraphs
    const parseRgb = (str) => {
      const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
    };
    const relLum = ([r, g, b]) => {
      const toLin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
    };
    const contrastRatio = (c1, c2) => {
      const l1 = relLum(c1);
      const l2 = relLum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const bodyStyle = getComputedStyle(document.body);
    const bodyBg = parseRgb(bodyStyle.backgroundColor) || [255, 255, 255];
    const bodyFg = parseRgb(bodyStyle.color) || [0, 0, 0];
    const bodyContrast = Number(contrastRatio(bodyFg, bodyBg).toFixed(2));

    // Form label checks
    const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]), select, textarea'));
    const missingLabels = inputs.filter((el) => {
      if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
      if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return false;
      if (el.closest('label')) return false;
      return true;
    }).length;

    return {
      url: location.href,
      navigation: nav
        ? {
            dnsMs: Math.max(0, Math.round(nav.domainLookupEnd - nav.domainLookupStart)),
            connectMs: Math.max(0, Math.round(nav.connectEnd - nav.connectStart)),
            ttfbMs: Math.max(0, Math.round(nav.responseStart - nav.requestStart)),
            domContentLoadedMs: Math.max(0, Math.round(nav.domContentLoadedEventEnd - nav.startTime)),
            loadEventMs: Math.max(0, Math.round(nav.loadEventEnd - nav.startTime)),
            transferSize: nav.transferSize || 0,
            decodedBodySize: nav.decodedBodySize || 0,
          }
        : null,
      fcpMs: fcpEntry ? Math.round(fcpEntry.startTime) : null,
      lcpMs: lcp,
      cls,
      resources: resSummary,
      mobile: {
        viewportWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        horizontalOverflow,
        smallTouchTargets,
      },
      accessibility: {
        bodyContrast,
        formInputs: inputs.length,
        missingLabels,
      },
    };
  } catch (err) {
    return { error: String(err?.message || err) };
  }
})();
