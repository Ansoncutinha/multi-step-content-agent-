'use strict';

const {
  extractClaimsFromPack,
  buildSourceIndex,
  verifyClaim,
  checkBrandAndChannels
} = require('../claimVerifier');
const { reviseDraft } = require('./writer');

async function auditPack(pack, factSheet, brand, logger, passLabel) {
  const claims = await logger.wrap(
    'reviewer',
    'extract_claims',
    { version: pack.version, pass: passLabel },
    () => extractClaimsFromPack(pack),
    (res) => ({
      summary: `[${passLabel}] Extracted ${res.length} factual/cited claim(s) across 5 deliverables`
    })
  );

  const sourceIndex = buildSourceIndex(factSheet);
  const claimChecks = await logger.wrap(
    'reviewer',
    'verify_claims_against_sources',
    { claimCount: claims.length, allowedSources: factSheet.sourceIds, pass: passLabel },
    () => claims.map((c) => verifyClaim(c, sourceIndex)),
    (res) => {
      const flagged = res.filter((r) => r.status === 'FLAGGED');
      return {
        status: flagged.length > 0 ? 'WARN' : 'OK',
        sourceIds: factSheet.sourceIds,
        summary: `[${passLabel}] Verified ${res.length - flagged.length}/${res.length} claim(s); caught ${flagged.length} unsourced/flawed claim(s)`
      };
    }
  );

  const brandIssues = await logger.wrap(
    'reviewer',
    'check_brand_voice',
    { brandId: brand.id, pass: passLabel },
    () => checkBrandAndChannels(pack, brand),
    (res) => ({
      status: res.length > 0 ? 'WARN' : 'OK',
      summary: `[${passLabel}] Brand voice & channel check: ${res.length} issue(s)`
    })
  );

  return {
    claims,
    claimChecks,
    flaggedClaims: claimChecks.filter((c) => c.status === 'FLAGGED'),
    verifiedClaims: claimChecks.filter((c) => c.status === 'VERIFIED'),
    brandIssues
  };
}

async function runReviewer({ brand, draftV1, factSheet, logger }) {
  // Pass 1: Audit Writer's v1 draft
  const pass1 = await auditPack(draftV1, factSheet, brand, logger, 'Pass 1 (v1 Draft)');

  let finalPack = draftV1;
  let pass2 = null;
  let revisionTriggered = false;

  if (pass1.flaggedClaims.length > 0) {
    revisionTriggered = true;

    await logger.wrap(
      'reviewer',
      'request_revision',
      {
        reason: 'Unsourced, invalid-citation, or misquoted claims detected',
        caughtCount: pass1.flaggedClaims.length,
        issueTypes: [...new Set(pass1.flaggedClaims.map((c) => c.issueType))]
      },
      () => ({
        requested: true,
        caughtClaims: pass1.flaggedClaims.map((c) => ({
          claimId: c.claimId,
          asset: c.asset,
          issueType: c.issueType,
          severity: c.severity,
          excerpt: c.excerpt
        }))
      }),
      () => ({
        status: 'WARN',
        summary: `Requested Writer revision for ${pass1.flaggedClaims.length} caught claim(s)`
      })
    );

    // Trigger Writer revision loop
    finalPack = await reviseDraft({
      brand,
      draft: draftV1,
      flaggedClaims: pass1.flaggedClaims,
      factSheet,
      logger
    });

    // Pass 2: Re-verify revised v2 pack
    pass2 = await auditPack(finalPack, factSheet, brand, logger, 'Pass 2 (v2 Revised)');
  }

  const remainingFlags = pass2 ? pass2.flaggedClaims.length : pass1.flaggedClaims.length;
  const remainingBrandIssues = pass2 ? pass2.brandIssues.length : pass1.brandIssues.length;
  const verdict = remainingFlags === 0 && remainingBrandIssues === 0 ? 'APPROVED' : 'NEEDS_ATTENTION';

  await logger.wrap(
    'reviewer',
    'finalize_review_verdict',
    { version: finalPack.version, verdict, caughtInV1: pass1.flaggedClaims.length, remainingFlags },
    () => ({ verdict, remainingFlags, remainingBrandIssues }),
    () => ({
      status: verdict === 'APPROVED' ? 'OK' : 'WARN',
      summary: `Final verdict: ${verdict} (${pass1.flaggedClaims.length} caught in v1, ${remainingFlags} remaining in ${finalPack.version})`
    })
  );

  return {
    verdict,
    revisionTriggered,
    caughtCount: pass1.flaggedClaims.length,
    caughtClaims: pass1.flaggedClaims,
    initialPass: {
      totalClaimsChecked: pass1.claimChecks.length,
      verifiedCount: pass1.verifiedClaims.length,
      flaggedCount: pass1.flaggedClaims.length,
      brandIssues: pass1.brandIssues,
      claimChecks: pass1.claimChecks
    },
    finalPass: pass2
      ? {
          totalClaimsChecked: pass2.claimChecks.length,
          verifiedCount: pass2.verifiedClaims.length,
          flaggedCount: pass2.flaggedClaims.length,
          brandIssues: pass2.brandIssues,
          claimChecks: pass2.claimChecks
        }
      : {
          totalClaimsChecked: pass1.claimChecks.length,
          verifiedCount: pass1.verifiedClaims.length,
          flaggedCount: pass1.flaggedClaims.length,
          brandIssues: pass1.brandIssues,
          claimChecks: pass1.claimChecks
        },
    finalPack
  };
}

module.exports = { runReviewer };
