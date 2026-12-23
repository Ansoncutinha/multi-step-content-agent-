'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const { runContentPipeline } = require('../src/orchestrator');
const { EXPORTS_DIR } = require('../src/exporter');
const { extractClaimsFromPack, buildSourceIndex, verifyClaim, checkBrandAndChannels } = require('../src/claimVerifier');
const { getBrandProfile, compileFactSheet } = require('../src/tools');
const { createServer } = require('../src/server');

test('full pipeline produces complete ShopZone content pack, logs every tool call, and catches unsourced claims', async () => {
  const result = await runContentPipeline({
    brandId: 'shopzone',
    offline: true,
    stressTestReviewer: true,
    writeExports: true
  });

  // 4 stages executed in order
  assert.deepEqual(
    result.stages.map((s) => s.id),
    ['planner', 'researcher', 'writer', 'reviewer']
  );

  // Weekly content pack deliverables
  assert.ok(result.finalPack.blog.title.length > 10);
  assert.ok(result.finalPack.blog.body.length > 150);
  assert.equal(result.finalPack.socialPosts.length, 3);
  assert.deepEqual(
    result.finalPack.socialPosts.map((p) => p.platform),
    ['LinkedIn', 'X', 'Instagram']
  );
  assert.ok(result.finalPack.newsletter.subject.length > 10);
  assert.ok(result.finalPack.newsletter.body.length > 100);

  // Reviewer caught all 3 injected flaws in v1
  assert.equal(result.review.revisionTriggered, true);
  assert.equal(result.review.caughtCount, 3);
  const issueTypes = new Set(result.review.caughtClaims.map((c) => c.issueType));
  assert.ok(issueTypes.has('MISSING_CITATION'), 'should catch MISSING_CITATION');
  assert.ok(issueTypes.has('INVALID_SOURCE_ID'), 'should catch INVALID_SOURCE_ID');
  assert.ok(issueTypes.has('MISQUOTED_METRIC'), 'should catch MISQUOTED_METRIC');

  // After remediation, v2 is APPROVED with 0 remaining flags
  assert.equal(result.finalPack.version, 'v2');
  assert.equal(result.review.finalPass.flaggedCount, 0);
  assert.equal(result.review.finalPass.brandIssues.length, 0);
  assert.equal(result.review.verdict, 'APPROVED');

  // Tool calls logged sequentially across all 4 agents
  assert.ok(result.toolLogs.length >= 18);
  const agentsSeen = new Set(result.toolLogs.map((l) => l.agent));
  assert.deepEqual([...agentsSeen].sort(), ['planner', 'researcher', 'reviewer', 'writer']);
  result.toolLogs.forEach((log, idx) => {
    assert.equal(log.step, idx + 1);
    assert.ok(log.timestamp);
    assert.ok(log.tool);
    assert.ok(log.summary);
  });

  // Exported files exist and are populated
  for (const fileName of [
    'weekly_content_pack.md',
    'weekly_content_pack.json',
    'tool_call_log.json',
    'tool_call_log.jsonl',
    'reviewer_report.json'
  ]) {
    const filePath = path.join(EXPORTS_DIR, fileName);
    assert.ok(fs.existsSync(filePath), `${fileName} should exist`);
    assert.ok(fs.statSync(filePath).size > 100, `${fileName} should be non-empty`);
  }

  const md = fs.readFileSync(path.join(EXPORTS_DIR, 'weekly_content_pack.md'), 'utf8');
  assert.ok(md.includes('## 6. Reviewer Audit'));
  assert.ok(md.includes('## 7. Complete Tool Call Log'));
  assert.ok(md.includes('MISSING_CITATION'));
});

test('clean run without stress test passes Pass 1 immediately', async () => {
  const result = await runContentPipeline({
    brandId: 'shopzone',
    offline: true,
    stressTestReviewer: false,
    writeExports: false
  });
  assert.equal(result.review.caughtCount, 0);
  assert.equal(result.review.revisionTriggered, false);
  assert.equal(result.finalPack.version, 'v1');
  assert.equal(result.review.verdict, 'APPROVED');
});

test('secondary brands (trailpeak & roastcraft) catch unsourced claims and recover to APPROVED', async () => {
  for (const brandId of ['trailpeak', 'roastcraft']) {
    const result = await runContentPipeline({
      brandId,
      offline: true,
      stressTestReviewer: true,
      writeExports: false
    });
    assert.ok(result.review.caughtCount >= 2, `${brandId} should catch unsourced claims`);
    assert.equal(result.review.finalPass.flaggedCount, 0, `${brandId} v2 should have 0 flags`);
    assert.equal(result.review.verdict, 'APPROVED', `${brandId} should be APPROVED`);
  }
});

test('claimVerifier flags forbidden brand phrases and oversized X posts', () => {
  const brand = getBrandProfile('shopzone');
  const factSheet = compileFactSheet(['SRC-01', 'SRC-02'], 'shopzone');
  const fakePack = {
    blog: { title: 'Test', body: 'This miracle device boosts productivity by 95%.' },
    socialPosts: [
      { platform: 'LinkedIn', copy: 'AirPods Pro 2 cost $249 [SRC-01].' },
      { platform: 'X', copy: 'A'.repeat(300) },
      { platform: 'Instagram', copy: 'Standard shipping is free on orders over $50 [SRC-02].' }
    ],
    newsletter: { subject: 'Digest', body: 'See deals below.' }
  };

  const claims = extractClaimsFromPack(fakePack);
  const index = buildSourceIndex(factSheet);
  const checks = claims.map((c) => verifyClaim(c, index));
  assert.ok(checks.some((c) => c.status === 'FLAGGED' && c.issueType === 'MISSING_CITATION'));

  const brandIssues = checkBrandAndChannels(fakePack, brand);
  assert.ok(brandIssues.some((i) => i.issueType === 'BRAND_VOICE'));
  assert.ok(brandIssues.some((i) => i.issueType === 'PLATFORM_LIMIT'));
});

test('HTTP server exposes health, brands, latest, run, and export endpoints', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const request = (urlPath, options = {}) => new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: urlPath, method: options.method || 'GET', headers: options.headers || {} }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    });
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });

  try {
    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(JSON.parse(health.body).ok, true);

    const brands = await request('/api/brands');
    assert.equal(brands.status, 200);
    assert.equal(JSON.parse(brands.body).brands.length, 3);

    const runRes = await request('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brandId: 'shopzone', offline: true, stressTestReviewer: true })
    });
    assert.equal(runRes.status, 200);
    const parsedRun = JSON.parse(runRes.body);
    assert.equal(parsedRun.review.verdict, 'APPROVED');
    assert.equal(parsedRun.review.caughtCount, 3);

    const mdExport = await request('/api/export/weekly_content_pack.md');
    assert.equal(mdExport.status, 200);
    assert.ok(mdExport.body.includes('# Weekly Content Pack'));

    const page = await request('/');
    assert.equal(page.status, 200);
    assert.ok(page.body.includes('Multi-step content agent'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
