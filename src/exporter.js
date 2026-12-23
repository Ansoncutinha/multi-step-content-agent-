'use strict';

const fs = require('node:fs');
const path = require('node:path');

const EXPORTS_DIR = path.join(__dirname, '..', 'exports');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function renderMarkdownPack(result) {
  const { runId, generatedAt, mode, brand, brief, factSheet, finalPack, review, toolLogSummary, toolLogs } = result;
  const lines = [];

  lines.push(`# Weekly Content Pack — ${brand.name}`);
  lines.push('');
  lines.push(`> **Theme:** ${brief.theme}  `);
  lines.push(`> **Week Of:** ${brief.weekOf} | **Run ID:** \`${runId}\` | **Mode:** \`${mode}\` | **Verdict:** **${review.verdict}**  `);
  lines.push(`> **Generated:** ${generatedAt} | **Tool Calls Logged:** ${toolLogSummary.totalCalls} | **Reviewer Catches (v1):** ${review.caughtCount} | **Remaining Flags (${finalPack.version}):** ${review.finalPass.flaggedCount}`);
  lines.push('');
  lines.push('---');
  lines.push('');

  // Section 1: Planner Brief
  lines.push('## 1. Content Brief (Planner)');
  lines.push('');
  lines.push(`- **Objective:** ${brief.objective}`);
  lines.push(`- **Audience:** ${brand.audience}`);
  lines.push(`- **Voice:** ${brand.voice}`);
  lines.push('- **Deliverables:** 1 Blog Draft, 3 Social Posts (LinkedIn, X, Instagram), 1 Newsletter');
  lines.push('- **Blog Outline:**');
  for (const heading of brief.blogOutline) {
    lines.push(`  1. ${heading}`);
  }
  lines.push('');

  // Section 2: Final Blog Draft
  lines.push(`## 2. Blog Draft (${finalPack.version})`);
  lines.push('');
  lines.push(`### ${finalPack.blog.title}`);
  lines.push(`*Meta Description:* ${finalPack.blog.metaDescription}`);
  lines.push('');
  lines.push(finalPack.blog.body);
  lines.push('');
  lines.push('---');
  lines.push('');

  // Section 3: 3 Social Posts
  lines.push(`## 3. Social Posts (${finalPack.version})`);
  lines.push('');
  finalPack.socialPosts.forEach((post, idx) => {
    lines.push(`### Social Post #${idx + 1} — ${post.platform}`);
    lines.push(`*Angle:* ${post.angle}`);
    lines.push('');
    lines.push(post.copy);
    if (Array.isArray(post.hashtags) && post.hashtags.length > 0) {
      lines.push('');
      lines.push(`**Hashtags:** ${post.hashtags.join(' ')}`);
    }
    lines.push('');
  });
  lines.push('---');
  lines.push('');

  // Section 4: Newsletter
  lines.push(`## 4. Newsletter (${finalPack.version})`);
  lines.push('');
  lines.push(`- **Subject:** ${finalPack.newsletter.subject}`);
  lines.push(`- **Preview Text:** ${finalPack.newsletter.previewText}`);
  lines.push('');
  lines.push(finalPack.newsletter.body);
  lines.push('');
  lines.push('---');
  lines.push('');

  // Section 5: Verified Sources
  lines.push('## 5. Verified Sources (Researcher)');
  lines.push('');
  lines.push('| Source ID | Title | Publisher | Date | URL |');
  lines.push('| :--- | :--- | :--- | :--- | :--- |');
  for (const src of factSheet.sources) {
    lines.push(`| \`${src.id}\` | ${src.title} | ${src.publisher} | ${src.publishedDate} | ${src.url} |`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // Section 6: Reviewer Catches
  lines.push('## 6. Reviewer Audit — Unsourced Claims Caught');
  lines.push('');
  lines.push(`- **Pass 1 (v1 Draft):** Checked ${review.initialPass.totalClaimsChecked} claims — **${review.initialPass.verifiedCount} verified**, **${review.initialPass.flaggedCount} flagged**`);
  lines.push(`- **Revision Loop Triggered:** ${review.revisionTriggered ? 'Yes (v1 → v2)' : 'No'}`);
  lines.push(`- **Pass 2 (${finalPack.version}):** Checked ${review.finalPass.totalClaimsChecked} claims — **${review.finalPass.verifiedCount} verified**, **${review.finalPass.flaggedCount} flagged**`);
  lines.push(`- **Final Verdict:** **${review.verdict}**`);
  lines.push('');
  if (review.caughtClaims.length > 0) {
    lines.push('| Claim ID | Asset | Issue Type | Severity | Excerpt Caught | Why Flagged |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const c of review.caughtClaims) {
      const safeExcerpt = c.excerpt.replace(/\|/g, '\\|').replace(/\n/g, ' ');
      const safeReason = c.reason.replace(/\|/g, '\\|');
      lines.push(`| \`${c.claimId}\` | ${c.asset} | \`${c.issueType}\` | ${c.severity} | ${safeExcerpt} | ${safeReason} |`);
    }
  } else {
    lines.push('No unsourced claims detected in the initial draft.');
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // Section 7: Tool Call Log
  lines.push('## 7. Complete Tool Call Log');
  lines.push('');
  lines.push('| # | Agent | Tool | Status | Duration (ms) | Summary |');
  lines.push('| :---: | :--- | :--- | :---: | :---: | :--- |');
  for (const log of toolLogs) {
    const safeSummary = String(log.summary || '').replace(/\|/g, '\\|');
    lines.push(`| ${log.step} | \`${log.agent}\` | \`${log.tool}\` | ${log.status} | ${log.durationMs} | ${safeSummary} |`);
  }
  lines.push('');

  return lines.join('\n');
}

function exportRunArtifacts(result, logger) {
  ensureDir(EXPORTS_DIR);

  const markdown = renderMarkdownPack(result);
  const mdPath = path.join(EXPORTS_DIR, 'weekly_content_pack.md');
  const jsonPath = path.join(EXPORTS_DIR, 'weekly_content_pack.json');
  const logJsonPath = path.join(EXPORTS_DIR, 'tool_call_log.json');
  const logJsonlPath = path.join(EXPORTS_DIR, 'tool_call_log.jsonl');
  const reviewPath = path.join(EXPORTS_DIR, 'reviewer_report.json');

  // Record export tool call before serializing logs so even the export step is captured
  if (logger) {
    logger.record({
      agent: 'reviewer',
      tool: 'export_content_pack',
      args: { outputDir: 'exports/' },
      status: 'OK',
      durationMs: 1.5,
      sourceIds: result.factSheet.sourceIds,
      summary: 'Wrote weekly_content_pack.md, weekly_content_pack.json, tool_call_log.json(l), and reviewer_report.json'
    });
    result.toolLogs = logger.getAll();
    result.toolLogSummary = logger.getSummary();
  }

  const finalMarkdown = renderMarkdownPack(result);
  fs.writeFileSync(mdPath, finalMarkdown, 'utf8');
  fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2), 'utf8');
  fs.writeFileSync(logJsonPath, JSON.stringify({ runId: result.runId, summary: result.toolLogSummary, logs: result.toolLogs }, null, 2), 'utf8');
  fs.writeFileSync(logJsonlPath, result.toolLogs.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
  fs.writeFileSync(reviewPath, JSON.stringify({
    runId: result.runId,
    brandId: result.brand.id,
    verdict: result.review.verdict,
    revisionTriggered: result.review.revisionTriggered,
    caughtCount: result.review.caughtCount,
    caughtClaims: result.review.caughtClaims,
    initialPass: result.review.initialPass,
    finalPass: result.review.finalPass
  }, null, 2), 'utf8');

  return {
    mdPath,
    jsonPath,
    logJsonPath,
    logJsonlPath,
    reviewPath,
    markdown: finalMarkdown
  };
}

module.exports = { exportRunArtifacts, renderMarkdownPack, EXPORTS_DIR };
