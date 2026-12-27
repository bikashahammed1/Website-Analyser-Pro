import { jsPDF } from 'jspdf';
import type { AnalysisReport, AppSettings } from './types';

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportReportCsv(report: AnalysisReport, cols: AppSettings['exportColumns']): void {
  const headers = ['Category', 'Check'];
  if (cols.status) headers.push('Status');
  if (cols.value) headers.push('Detected Value');
  if (cols.recommended) headers.push('Recommended');
  if (cols.description) headers.push('Description');
  if (cols.solution) headers.push('Solution');

  const rows = [headers.join(',')];
  for (const c of report.checks) {
    const line = [escapeCsvCell(c.category), escapeCsvCell(c.label)];
    if (cols.status) line.push(escapeCsvCell(c.status.toUpperCase()));
    if (cols.value) line.push(escapeCsvCell(c.value));
    if (cols.recommended) line.push(escapeCsvCell(c.recommended));
    if (cols.description) line.push(escapeCsvCell(c.description));
    if (cols.solution) line.push(escapeCsvCell(c.solution || ''));
    rows.push(line.join(','));
  }

  triggerDownload(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), `website-analyser-pro-${report.domain}.csv`);
}

export function exportBrokenLinksCsv(report: AnalysisReport): void {
  const headers = ['URL', 'Type', 'Status', 'Verdict', 'Redirected', 'Final URL', 'Anchor Text', 'Source Page'];
  const rows = [headers.join(',')];
  for (const l of report.links) {
    rows.push(
      [
        escapeCsvCell(l.url),
        escapeCsvCell(l.isInternal ? 'Internal' : 'External'),
        escapeCsvCell(l.status ?? ''),
        escapeCsvCell(l.verdict),
        escapeCsvCell(l.redirected ? 'Yes' : 'No'),
        escapeCsvCell(l.finalUrl || ''),
        escapeCsvCell(l.text),
        escapeCsvCell(l.sourcePage),
      ].join(',')
    );
  }
  triggerDownload(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), `broken-links-${report.domain}.csv`);
}

export function exportKeywordsCsv(report: AnalysisReport): void {
  const ki = report.keywordIntelligence;
  if (!ki) return;
  const headers = [
    'Keyword',
    'Type',
    'Google SEO Score (0-100)',
    'Google Tier',
    'AI Search Score (0-100)',
    'AI Tier',
    'Occurrences',
    'Density %',
    'Intent',
    'In Title',
    'In H1',
    'In URL',
    'In Meta Desc',
    'In H2/H3',
    'In First 100w',
    'In ALT',
    'In Anchor',
    'In Schema',
    'In Q&A / Direct Answer',
    'In List/Table',
    'Improvement Tip',
    'Live SERP Position',
  ];
  const rows = [headers.join(',')];
  for (const k of ki.keywords) {
    rows.push(
      [
        escapeCsvCell(k.keyword),
        escapeCsvCell(k.type),
        escapeCsvCell(k.googleScore),
        escapeCsvCell(k.googleTier),
        escapeCsvCell(k.aiScore),
        escapeCsvCell(k.aiTier),
        escapeCsvCell(k.occurrences),
        escapeCsvCell(k.densityPercent),
        escapeCsvCell(k.intentHint),
        escapeCsvCell(k.placements.inTitle ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inH1 ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inUrl ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inMetaDesc ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inH2H3 ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inFirst100 ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inAlt ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inAnchor ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inSchema ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inQuestionOrAnswer ? 'Yes' : 'No'),
        escapeCsvCell(k.placements.inListOrTable ? 'Yes' : 'No'),
        escapeCsvCell(k.improvementTip),
        escapeCsvCell('Requires external data (Search Console / SERP API)'),
      ].join(',')
    );
  }
  triggerDownload(
    new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }),
    `keywords-ai-seo-${report.domain}.csv`
  );
}

export function exportSocialLinksCsv(report: AnalysisReport): void {
  const sb = report.socialAndBusinesses;
  if (!sb) return;
  const headers = ['#', 'Zone', 'Platform', 'Handle / Username', 'URL', 'Phone Number', 'Anchor / Label', 'Source', 'Found On Page'];
  const rows = [headers.join(',')];
  sb.socialLinks.forEach((s, idx) => {
    rows.push(
      [
        idx + 1,
        escapeCsvCell(s.zone || 'body'),
        escapeCsvCell(s.platform),
        escapeCsvCell(s.handle),
        escapeCsvCell(s.url),
        escapeCsvCell(s.phone || ''),
        escapeCsvCell(s.anchorText),
        escapeCsvCell(s.source),
        escapeCsvCell(s.foundOnPage),
      ].join(',')
    );
  });
  triggerDownload(
    new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }),
    `social-links-${report.domain}.csv`
  );
}

export function exportPromotedBusinessesCsv(report: AnalysisReport): void {
  const sb = report.socialAndBusinesses;
  if (!sb) return;
  const headers = ['#', 'Business Name', 'Website URL', 'Directory Profile URL', 'Phone Number', 'Email', 'Address', 'Category', 'Social Links', 'Source', 'Found On Page'];
  const rows = [headers.join(',')];
  sb.promotedBusinesses.forEach((b, idx) => {
    rows.push(
      [
        idx + 1,
        escapeCsvCell(b.name),
        escapeCsvCell(b.websiteUrl || ''),
        escapeCsvCell(b.profileUrl || ''),
        escapeCsvCell(b.phone || ''),
        escapeCsvCell(b.email || ''),
        escapeCsvCell(b.address || ''),
        escapeCsvCell(b.category || ''),
        escapeCsvCell(b.socialLinks.map((sl) => `${sl.platform}: ${sl.url}`).join(' | ')),
        escapeCsvCell(b.source),
        escapeCsvCell(b.foundOnPage),
      ].join(',')
    );
  });
  triggerDownload(
    new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }),
    `promoted-businesses-${report.domain}.csv`
  );
}

export async function copyPromotedBusinessesForExcel(report: AnalysisReport): Promise<void> {
  const sb = report.socialAndBusinesses;
  if (!sb) return;
  const clean = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim();
  const headers = ['#', 'Business Name', 'Website URL', 'Directory Profile URL', 'Phone Number', 'Email', 'Address', 'Social Links', 'Source'];
  const lines = [headers.join('\t')];
  sb.promotedBusinesses.forEach((b, idx) => {
    lines.push(
      [
        String(idx + 1),
        clean(b.name),
        clean(b.websiteUrl || ''),
        clean(b.profileUrl || ''),
        clean(b.phone || ''),
        clean(b.email || ''),
        clean(b.address || ''),
        clean(b.socialLinks.map((sl) => sl.url).join(' | ')),
        clean(b.source),
      ].join('\t')
    );
  });
  await navigator.clipboard.writeText(lines.join('\n'));
}

export async function copyReportForExcel(report: AnalysisReport, cols: AppSettings['exportColumns']): Promise<void> {
  const headers = ['Domain', 'Category', 'Check'];
  if (cols.status) headers.push('Status');
  if (cols.value) headers.push('Detected Value');
  if (cols.recommended) headers.push('Recommended');
  if (cols.description) headers.push('Description');
  if (cols.solution) headers.push('Solution');

  const lines = [headers.join('\t')];
  for (const c of report.checks) {
    const clean = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim();
    const row = [clean(report.domain), clean(c.category), clean(c.label)];
    if (cols.status) row.push(c.status.toUpperCase());
    if (cols.value) row.push(clean(c.value));
    if (cols.recommended) row.push(clean(c.recommended));
    if (cols.description) row.push(clean(c.description));
    if (cols.solution) row.push(clean(c.solution || ''));
    lines.push(row.join('\t'));
  }
  await navigator.clipboard.writeText(lines.join('\n'));
}

export function exportReportJson(report: AnalysisReport): void {
  const json = JSON.stringify(report, null, 2);
  triggerDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), `website-analyser-pro-${report.domain}.json`);
}

export function exportRecommendationsMarkdown(report: AnalysisReport): void {
  const lines: string[] = [
    `# Website Analyser Pro — SEO Recommendations`,
    ``,
    `- **Domain:** ${report.domain}`,
    `- **URL:** ${report.finalUrl}`,
    `- **Date:** ${new Date(report.createdAt).toLocaleString()}`,
    `- **Overall Score:** ${report.scores.overall.score ?? 'N/A'}/100`,
    ``,
    `## Action Checklist`,
    ``,
  ];

  for (const a of report.actions.filter((x) => x.priority !== 'passed')) {
    lines.push(`### [${a.priority.toUpperCase()}] ${a.title}`);
    lines.push(`- **Status:** ${a.fixed ? 'Fixed' : 'Pending'}`);
    lines.push(`- **Detected:** ${a.currentCondition}`);
    lines.push(`- **Why it matters:** ${a.whyItMatters}`);
    lines.push(`- **Solution:** ${a.solution}`);
    if (a.codeExample) {
      lines.push('```html');
      lines.push(a.codeExample);
      lines.push('```');
    }
    lines.push('');
  }

  if (report.onPage) {
    lines.push(`## On-Page SEO Summary`);
    lines.push(`- **Title Width (est.):** ${report.onPage.serp.titlePxEstimate}px (${report.onPage.serp.titleTruncated ? 'may truncate' : 'good'})`);
    lines.push(`- **Meta Desc Width (est.):** ${report.onPage.serp.descPxEstimate}px`);
    lines.push(`- **URL Status:** ${report.onPage.urlAudit.isClean ? 'Clean' : report.onPage.urlAudit.issues.join(', ')}`);
    lines.push(`- **Canonical Status:** ${report.onPage.urlAudit.canonicalStatus}`);
    lines.push(`- **E-E-A-T Trust Signals:** ${report.onPage.eeat.scoreSignalsPresent}/${report.onPage.eeat.scoreSignalsTotal}`);
    lines.push(`- **Links:** ${report.onPage.linkArchitecture.internal} internal, ${report.onPage.linkArchitecture.external} external, ${report.onPage.linkArchitecture.dofollow} dofollow, ${report.onPage.linkArchitecture.nofollow} nofollow`);
    lines.push('');
  }

  if (report.offPage) {
    lines.push(`## Off-Page SEO Summary (Observable)`);
    lines.push(`- **Domain Age (RDAP):** ${report.offPage.domainAuthoritySignals.domainAgeLabel}`);
    lines.push(`- **External Domains Linked:** ${report.offPage.outboundProfile.uniqueExternalDomains}`);
    lines.push(`- **Official Social Profiles:** ${report.offPage.socialProfiles.length}`);
    lines.push(`- **SPF / DMARC:** SPF=${report.offPage.emailTrust.hasSpf ? 'Yes' : 'No'}, DMARC=${report.offPage.emailTrust.hasDmarc ? 'Yes' : 'No'}`);
    lines.push(`- **Discovery Files Found:** ${report.offPage.discoveryFiles.filter((f) => f.found).map((f) => f.path).join(', ') || 'None'}`);
    lines.push(`- **Backlinks / Referring Domains / DA:** Requires external data`);
    lines.push('');
  }

  if (report.keywordIntelligence) {
    const ki = report.keywordIntelligence;
    lines.push(`## Keywords & AI Search Readiness (GEO / AEO)`);
    lines.push(`- **Google Keyword Score (Avg Top):** ${ki.overallGoogleKeywordScore}/100`);
    lines.push(`- **AI Search Score (Avg Top):** ${ki.overallAiSearchScore}/100`);
    lines.push(`- **Keywords Analyzed:** ${ki.totalKeywordsAnalyzed}`);
    lines.push('');
    lines.push('| Keyword | Google Score | AI Search Score | Count | Density | Intent |');
    lines.push('| --- | ---: | ---: | ---: | ---: | --- |');
    for (const k of ki.keywords.slice(0, 15)) {
      lines.push(`| ${k.keyword} | ${k.googleScore}/100 | ${k.aiScore}/100 | ${k.occurrences} | ${k.densityPercent}% | ${k.intentHint} |`);
    }
    lines.push('');
  }

  if (report.socialAndBusinesses) {
    const sb = report.socialAndBusinesses;
    lines.push(`## Social Media, Contacts & Promoted Businesses`);
    lines.push(`- **Social Links Found:** ${sb.socialLinks.length}`);
    lines.push(`- **Phones:** ${sb.phones.join(', ') || 'None'}`);
    lines.push(`- **Emails:** ${sb.emails.join(', ') || 'None'}`);
    lines.push(`- **Promoted Businesses:** ${sb.promotedBusinesses.length}`);
    lines.push('');
    if (sb.promotedBusinesses.length > 0) {
      lines.push('| Business Name | Website URL | Phone | Email | Address |');
      lines.push('| --- | --- | --- | --- | --- |');
      for (const b of sb.promotedBusinesses.slice(0, 30)) {
        lines.push(`| ${b.name} | ${b.websiteUrl || '—'} | ${b.phone || '—'} | ${b.email || '—'} | ${b.address || '—'} |`);
      }
      lines.push('');
    }
  }

  lines.push(`## Generated SEO Code Templates`);
  lines.push('');
  lines.push('### Meta & Social Tags');
  lines.push('```html');
  lines.push(report.generatedCode.titleTag);
  lines.push(report.generatedCode.metaDescriptionTag);
  lines.push(report.generatedCode.canonicalTag);
  lines.push(report.generatedCode.robotsTag);
  lines.push(report.generatedCode.viewportTag);
  lines.push(report.generatedCode.openGraphTags);
  lines.push(report.generatedCode.twitterCardTags);
  lines.push('```');
  lines.push('');
  lines.push('---');
  lines.push('© Bikash Ahammed • Website Analyser Pro');

  triggerDownload(
    new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }),
    `website-analyser-pro-recommendations-${report.domain}.md`
  );
}

export function exportReportPdf(report: AnalysisReport): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  // Header band
  doc.setFillColor(9, 14, 31);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(34, 211, 238);
  doc.setFontSize(10);
  doc.text('WEBSITE ANALYSER PRO REPORT', margin, 30);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text(report.domain, margin, 54);
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`URL: ${report.finalUrl}  |  Date: ${new Date(report.createdAt).toLocaleString()}  |  HTTP ${report.statusCode}`, margin, 72);

  y = 112;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text('Category Scores (0–100)', margin, y);
  y += 18;

  const scoreList = Object.values(report.scores);
  doc.setFontSize(9.5);
  scoreList.forEach((s, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = margin + col * 130;
    const ry = y + row * 40;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(x, ry, 122, 32, 4, 4, 'F');
    doc.setTextColor(71, 85, 105);
    doc.text(s.label, x + 8, ry + 13);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text(s.score !== null ? `${s.score}/100` : 'N/A', x + 8, ry + 27);
    doc.setFontSize(9.5);
  });

  y += Math.ceil(scoreList.length / 4) * 40 + 18;

  if (report.onPage || report.offPage) {
    ensureSpace(88);
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('On-Page & Off-Page SEO Highlights', margin, y);
    y += 14;
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    if (report.onPage) {
      doc.text(
        `On-Page: Title ~${report.onPage.serp.titlePxEstimate}px | Desc ~${report.onPage.serp.descPxEstimate}px | URL: ${report.onPage.urlAudit.isClean ? 'Clean' : 'Issues'} | E-E-A-T: ${report.onPage.eeat.scoreSignalsPresent}/${report.onPage.eeat.scoreSignalsTotal} | Links: ${report.onPage.linkArchitecture.internal} int / ${report.onPage.linkArchitecture.external} ext`,
        margin,
        y
      );
      y += 12;
    }
    if (report.offPage) {
      doc.text(
        `Off-Page: Domain Age: ${report.offPage.domainAuthoritySignals.domainAgeLabel} | Social: ${report.offPage.socialProfiles.length} | Ext Domains: ${report.offPage.outboundProfile.uniqueExternalDomains} | SPF: ${report.offPage.emailTrust.hasSpf ? 'Yes' : 'No'} | DMARC: ${report.offPage.emailTrust.hasDmarc ? 'Yes' : 'No'}`,
        margin,
        y
      );
      y += 12;
      doc.text('Backlinks / Referring Domains / DA: Requires external data (never fabricated)', margin, y);
      y += 12;
    }
    if (report.keywordIntelligence) {
      const ki = report.keywordIntelligence;
      const topList = ki.keywords
        .slice(0, 4)
        .map((k) => `${k.keyword} (G:${k.googleScore}/AI:${k.aiScore})`)
        .join(', ');
      doc.text(
        `Keywords & AI Search: Google Avg ${ki.overallGoogleKeywordScore}/100 | AI Search Avg ${ki.overallAiSearchScore}/100 | Top: ${topList || 'N/A'}`,
        margin,
        y
      );
      y += 14;
    }
  }

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Audit Findings', margin, y);
  y += 14;

  for (const c of report.checks) {
    ensureSpace(46);
    const statusColor: [number, number, number] =
      c.status === 'pass'
        ? [22, 163, 74]
        : c.status === 'warning'
          ? [217, 119, 6]
          : c.status === 'fail'
            ? [220, 38, 38]
            : [100, 116, 139];

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 13;
    doc.setFontSize(9.5);
    doc.setTextColor(...statusColor);
    doc.text(`[${c.status.toUpperCase()}]`, margin, y);
    doc.setTextColor(15, 23, 42);
    doc.text(`${c.label} (${c.category})`, margin + 62, y);
    y += 12;
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const valLine = doc.splitTextToSize(`Value: ${c.value}`, pageWidth - margin * 2);
    doc.text(valLine, margin, y);
    y += valLine.length * 10;
    if (c.status !== 'pass' && c.solution) {
      const solLine = doc.splitTextToSize(`Fix: ${c.solution}`, pageWidth - margin * 2);
      ensureSpace(solLine.length * 10 + 4);
      doc.text(solLine, margin, y);
      y += solLine.length * 10;
    }
    y += 4;
  }

  ensureSpace(64);
  y += 12;
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Priority Action Checklist', margin, y);
  y += 14;
  doc.setFontSize(8.5);
  for (const a of report.actions.filter((x) => x.priority !== 'passed').slice(0, 20)) {
    ensureSpace(16);
    doc.setTextColor(51, 65, 85);
    doc.text(`[ ] (${a.priority.toUpperCase()}) ${a.title} — ${a.solution.slice(0, 95)}`, margin, y);
    y += 13;
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('© Bikash Ahammed • Website Analyser Pro', margin, pageHeight - 20);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 45, pageHeight - 20);
  }

  doc.save(`website-analyser-pro-${report.domain}.pdf`);
}
