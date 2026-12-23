'use strict';

const crypto = require('node:crypto');
const { ToolLogger } = require('./toolLogger');
const { runPlanner } = require('./agents/planner');
const { runResearcher } = require('./agents/researcher');
const { runWriter } = require('./agents/writer');
const { runReviewer } = require('./agents/reviewer');
const { exportRunArtifacts } = require('./exporter');

async function runContentPipeline(options = {}) {
  const brandId = options.brandId || process.env.DEFAULT_BRAND || 'shopzone';
  const weekOf = options.weekOf || null;
  const customTheme = options.customTheme || '';
  const apiKey = options.apiKey !== undefined ? options.apiKey : (process.env.GEMINI_API_KEY || '');
  const forceOffline = Boolean(options.offline);
  const mode = !forceOffline && apiKey && apiKey !== 'your_gemini_api_key_here' ? 'live' : 'offline';
  const stressTestReviewer = options.stressTestReviewer !== undefined ? Boolean(options.stressTestReviewer) : true;
  const writeExports = options.writeExports !== undefined ? Boolean(options.writeExports) : true;

  const startedAt = performance.now();
  const runId = `run-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const logger = new ToolLogger(runId);

  // Stage 1: Planner
  const stageStart1 = performance.now();
  const { brand, calendar, brief } = await runPlanner({
    brandId,
    weekOf,
    customTheme,
    logger,
    mode,
    apiKey
  });
  const plannerDurationMs = Number((performance.now() - stageStart1).toFixed(2));

  // Stage 2: Researcher
  const stageStart2 = performance.now();
  const { catalog, policies, factSheet } = await runResearcher({
    brand,
    brief,
    logger
  });
  const researcherDurationMs = Number((performance.now() - stageStart2).toFixed(2));

  // Stage 3: Writer
  const stageStart3 = performance.now();
  const draftV1 = await runWriter({
    brand,
    brief,
    factSheet,
    logger,
    mode,
    apiKey,
    stressTestReviewer
  });
  const writerDurationMs = Number((performance.now() - stageStart3).toFixed(2));

  // Stage 4: Reviewer (+ automatic revision pass if unsourced claims are caught)
  const stageStart4 = performance.now();
  const review = await runReviewer({
    brand,
    draftV1,
    factSheet,
    logger
  });
  const reviewerDurationMs = Number((performance.now() - stageStart4).toFixed(2));

  const totalDurationMs = Number((performance.now() - startedAt).toFixed(2));

  const result = {
    runId,
    generatedAt: new Date().toISOString(),
    mode,
    stressTestReviewer,
    totalDurationMs,
    stages: [
      { id: 'planner', label: 'Planner', durationMs: plannerDurationMs, status: 'DONE', detail: `Brief ready (${brief.researchQuestions.length} research questions)` },
      { id: 'researcher', label: 'Researcher', durationMs: researcherDurationMs, status: 'DONE', detail: `${factSheet.sourceCount} verified sources (${factSheet.facts.length} facts)` },
      { id: 'writer', label: 'Writer', durationMs: writerDurationMs, status: 'DONE', detail: `Drafted blog, 3 social posts & newsletter (${draftV1.version})` },
      {
        id: 'reviewer',
        label: 'Reviewer',
        durationMs: reviewerDurationMs,
        status: review.verdict === 'APPROVED' ? 'APPROVED' : 'WARN',
        detail: `Caught ${review.caughtCount} unsourced claim(s) in v1 → ${review.finalPack.version} ${review.verdict}`
      }
    ],
    brand: {
      id: brand.id,
      name: brand.name,
      tagline: brand.tagline,
      industry: brand.industry,
      audience: brand.audience,
      voice: brand.voice,
      cta: brand.cta
    },
    calendar,
    brief,
    catalogCount: catalog.productCount,
    policies,
    factSheet,
    draftV1,
    finalPack: review.finalPack,
    review: {
      verdict: review.verdict,
      revisionTriggered: review.revisionTriggered,
      caughtCount: review.caughtCount,
      caughtClaims: review.caughtClaims,
      initialPass: review.initialPass,
      finalPass: review.finalPass
    },
    toolLogs: logger.getAll(),
    toolLogSummary: logger.getSummary()
  };

  if (writeExports) {
    const exported = exportRunArtifacts(result, logger);
    result.markdown = exported.markdown;
    result.exportFiles = [
      'exports/weekly_content_pack.md',
      'exports/weekly_content_pack.json',
      'exports/tool_call_log.json',
      'exports/tool_call_log.jsonl',
      'exports/reviewer_report.json'
    ];
  }

  return result;
}

module.exports = { runContentPipeline };
