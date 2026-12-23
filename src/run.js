'use strict';

const { loadEnvFile } = require('./env');
loadEnvFile();

const { runContentPipeline } = require('./orchestrator');

function parseArgs(argv) {
  const opts = {
    brandId: process.env.DEFAULT_BRAND || 'shopzone',
    offline: false,
    stressTestReviewer: true,
    customTheme: ''
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--offline') opts.offline = true;
    else if (arg === '--no-stress-test') opts.stressTestReviewer = false;
    else if (arg === '--brand' && argv[i + 1]) opts.brandId = argv[++i];
    else if (arg === '--theme' && argv[i + 1]) opts.customTheme = argv[++i];
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`\nRunning Multi-Step Content Agent (brand: ${opts.brandId}, offline: ${opts.offline}, stressTest: ${opts.stressTestReviewer})...`);
  const result = await runContentPipeline({
    brandId: opts.brandId,
    offline: opts.offline,
    stressTestReviewer: opts.stressTestReviewer,
    customTheme: opts.customTheme,
    writeExports: true
  });

  console.log('\n=== PIPELINE SUMMARY ===');
  console.log(`Run ID:          ${result.runId}`);
  console.log(`Brand:           ${result.brand.name}`);
  console.log(`Mode:            ${result.mode}`);
  console.log(`Theme:           ${result.brief.theme}`);
  console.log(`Deliverables:    1 Blog + ${result.finalPack.socialPosts.length} Social Posts + 1 Newsletter`);
  console.log(`Tool Calls:      ${result.toolLogSummary.totalCalls} logged (${result.totalDurationMs} ms total)`);
  console.log(`Reviewer (v1):   ${result.review.initialPass.verifiedCount} verified / ${result.review.caughtCount} CAUGHT`);
  console.log(`Reviewer (${result.finalPack.version}):   ${result.review.finalPass.verifiedCount} verified / ${result.review.finalPass.flaggedCount} remaining`);
  console.log(`Final Verdict:   ${result.review.verdict}`);

  if (result.review.caughtClaims.length > 0) {
    console.log('\n=== REVIEWER CATCHES (v1 DRAFT) ===');
    for (const c of result.review.caughtClaims) {
      console.log(`  [${c.claimId}] ${c.asset} | ${c.issueType} (${c.severity})`);
      console.log(`    Excerpt: ${c.excerpt}`);
      console.log(`    Reason:  ${c.reason}`);
    }
  }

  console.log('\n=== EXPORTED FILES ===');
  for (const file of result.exportFiles || []) {
    console.log(`  - ${file}`);
  }
  console.log('');
}

main().catch((err) => {
  console.error('Pipeline failed:', err.message);
  process.exit(1);
});
