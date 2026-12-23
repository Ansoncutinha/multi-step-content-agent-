'use strict';

const { generateJsonWithGemini } = require('../llm');

function pickBrandCopy(brand, brief, factSheet, includeUnsourcedDemo) {
  if (brand.id === 'shopzone') {
    const blogUnsourced = includeUnsourcedDemo
      ? '\n\nRecent industry surveys report that 81% of remote workers replace their laptop every 18 months because of hidden compatibility issues.'
      : '';
    const linkedinUnsourced = includeUnsourcedDemo
      ? '\n\nShopZone buyers save an average of $320 per year by timing upgrades early [SRC-99].'
      : '';
    const newsletterUnsourced = includeUnsourcedDemo
      ? '\n\n- Flash note: Save 15% when bundling any laptop with an audio accessory [SRC-02].'
      : '';

    return {
      blog: {
        title: `${brief.theme}: A Practical Buyer's Guide`,
        metaDescription: 'Compare verified specs, stock status, bundle pricing, and return policies before choosing your next everyday laptop setup.',
        body: [
          'Buying an everyday work setup should feel straightforward—not like decoding fine print. Across 1,240 pre-purchase support tickets in November 2026, 62% asked about RAM/storage specs, stock status, or return policy terms before ordering [SRC-03]. That tells us shoppers want clear facts up front.',
          '',
          '## Start with the Right Spec Baseline',
          '16GB RAM has become the recommended baseline for multitasking across browser tabs, video calls, and office documents [SRC-04]. Right now, the MacBook Air M3 is priced at $1,099 in stock with 16GB RAM and 256GB SSD [SRC-01]. If you are cross-shopping Windows ultraportables, note that the Dell XPS 13 is priced at $999 and is currently out of stock [SRC-01].',
          '',
          '## Pair Audio Smartly to Lower the Total',
          'For calls and focused work, AirPods Pro 2 are priced at $249 in stock with Active Noise Cancellation and a USB-C charging case [SRC-01]. Bundling any laptop with an audio accessory unlocks an 8% discount: MacBook Air M3 ($1,099) plus AirPods Pro 2 ($249) drops from $1,348 to $1,240.16 [SRC-02].',
          '',
          '## Know Your Delivery & Return Terms Before Checkout',
          'Standard shipping is free on orders over $50; express shipping is a flat $15 [SRC-02]. Even better, ShopZone offers a 30-day return window with a $0 restocking fee on unused items in original packaging [SRC-02]. Clear comparison sheets reduced repeat pre-purchase follow-up questions by 24% across laptop product pages [SRC-03].' + blogUnsourced,
          '',
          `## Next Step`,
          `${brand.cta}.`
        ].join('\n')
      },
      socialPosts: [
        {
          platform: 'LinkedIn',
          angle: brief.socialAngles.linkedin,
          copy: [
            'Most tech buyers are not asking for hype—they want three straight answers before clicking Buy.',
            '',
            'Across 1,240 pre-purchase support tickets in November 2026, 62% asked about RAM/storage specs, stock status, or return policy terms before ordering [SRC-03].',
            '',
            'This week’s verified snapshot:',
            '- MacBook Air M3: $1,099 in stock with 16GB RAM and 256GB SSD [SRC-01]',
            '- AirPods Pro 2: $249 in stock with Active Noise Cancellation [SRC-01]',
            '- Bundle discount: 8% off drops the pair from $1,348 to $1,240.16 [SRC-02]',
            linkedinUnsourced ? linkedinUnsourced.trim() : 'Clear comparison sheets reduced repeat pre-purchase follow-up questions by 24% across laptop product pages [SRC-03].',
            '',
            `${brand.cta}.`
          ].join('\n'),
          hashtags: brand.hashtags.slice(0, 3)
        },
        {
          platform: 'X',
          angle: brief.socialAngles.x,
          copy: 'Quick laptop check: MacBook Air M3 ($1,099, 16GB RAM) + AirPods Pro 2 ($249) bundle saves 8%, dropping $1,348 to $1,240.16 [SRC-01] [SRC-02]. Free shipping over $50 + 30-day returns [SRC-02].',
          hashtags: ['#ShopZone', '#SmartTech']
        },
        {
          platform: 'Instagram',
          angle: brief.socialAngles.instagram,
          copy: [
            'Slide through this week’s no-guesswork desk setup checklist:',
            '',
            'Slide 1: 16GB RAM is the recommended baseline for multitasking across browser tabs and video calls [SRC-04].',
            'Slide 2: MacBook Air M3 is $1,099 in stock with 16GB RAM and 256GB SSD [SRC-01].',
            'Slide 3: AirPods Pro 2 are $249 in stock with Active Noise Cancellation [SRC-01].',
            'Slide 4: Pair any laptop + audio item for 8% off ($1,348 drops to $1,240.16) [SRC-02].',
            'Slide 5: 30-day return window with a $0 restocking fee [SRC-02].',
            '',
            `Save this before your next upgrade. ${brand.cta}.`
          ].join('\n'),
          hashtags: brand.hashtags
        }
      ],
      newsletter: {
        subject: 'Your Weekly Tech Setup Digest: Real Specs, Live Stock & an 8% Bundle Breakdown',
        previewText: 'No guesswork—verified pricing on MacBook Air M3, AirPods Pro 2, and our 30-day return terms.',
        body: [
          'Hi there,',
          '',
          'This week we are focusing on one simple habit: verifying specs, stock, and return policies before spending a dollar.',
          '',
          '## Featured Guide',
          `In our new post, we break down why 62% of 1,240 pre-purchase support tickets in November 2026 came down to RAM/storage specs, stock status, or return policy terms [SRC-03].`,
          '',
          '## Verified Picks This Week',
          '- MacBook Air M3: $1,099 in stock with 16GB RAM and 256GB SSD [SRC-01].',
          '- AirPods Pro 2: $249 in stock with Active Noise Cancellation and a USB-C charging case [SRC-01].',
          '- iPhone 15: $699 in stock with 128GB storage [SRC-01].',
          '- Dell XPS 13: $999 and currently out of stock [SRC-01].',
          newsletterUnsourced || '- Laptop + Audio Bundle: Save 8% — $1,348 becomes $1,240.16 [SRC-02].',
          '',
          '## Policy Reminder',
          'Standard shipping is free on orders over $50; express shipping is a flat $15 [SRC-02]. Unused items in original packaging qualify for a 30-day return window with a $0 restocking fee [SRC-02].',
          '',
          `CTA: ${brand.cta}.`,
          '— The ShopZone Editorial Team'
        ].join('\n')
      }
    };
  }

  // Generic template built strictly from verified factSheet sources for TrailPeak, RoastCraft, etc.
  const srcList = factSheet.sources || [];
  const f1 = srcList[0] ? `${srcList[0].keyFacts[0]} [${srcList[0].id}]` : '';
  const f2 = srcList[0] && srcList[0].keyFacts[1] ? `${srcList[0].keyFacts[1]} [${srcList[0].id}]` : '';
  const f3 = srcList[1] ? `${srcList[1].keyFacts[0]} [${srcList[1].id}]` : '';
  const f4 = srcList[1] && srcList[1].keyFacts[1] ? `${srcList[1].keyFacts[1]} [${srcList[1].id}]` : '';
  const f5 = srcList[1] && srcList[1].keyFacts[2] ? `${srcList[1].keyFacts[2]} [${srcList[1].id}]` : '';
  const f6 = srcList[2] ? `${srcList[2].keyFacts[0]} [${srcList[2].id}]` : '';

  const blogUnsourced = includeUnsourcedDemo
    ? '\n\nIndustry surveys report that 84% of enthusiasts see immediate performance gains within 24 hours.'
    : '';
  const socialUnsourced = includeUnsourcedDemo
    ? '\n\nField reviewers rate this our #1 most trusted seasonal pick [SRC-99].'
    : '';
  const newsletterUnsourced = includeUnsourcedDemo
    ? '\n\n- Member tip: Save 25% on all orders this Friday only [SRC-06].'
    : '';

  return {
    blog: {
      title: `${brief.theme}: What the Verified Notes Show`,
      metaDescription: `An evidence-backed weekly guide from ${brand.name} covering verified product specs, pricing, and policies.`,
      body: [
        `When choosing gear from ${brand.name}, clear facts beat vague marketing copy every time. ${f6}`.trim(),
        '',
        '## Key Specs & Verified Pricing',
        `${f1} ${f2}`.trim(),
        '',
        '## Shipping, Returns & Bundle Terms',
        `${f3} ${f4} ${f5}`.trim() + blogUnsourced,
        '',
        '## Next Step',
        `${brand.cta}.`
      ].join('\n')
    },
    socialPosts: [
      {
        platform: 'LinkedIn',
        angle: brief.socialAngles.linkedin,
        copy: [
          `This week at ${brand.name}: ${brief.theme}.`,
          f1,
          f3,
          socialUnsourced ? socialUnsourced.trim() : f5,
          `${brand.cta}.`
        ].filter(Boolean).join('\n\n'),
        hashtags: brand.hashtags.slice(0, 3)
      },
    {
        platform: 'X',
        angle: brief.socialAngles.x,
        copy: `${brand.name} weekly fact: ${f1 || brief.theme}`.trim().slice(0, 265),
        hashtags: brand.hashtags.slice(0, 2)
      },
      {
        platform: 'Instagram',
        angle: brief.socialAngles.instagram,
        copy: [
          `${brand.name} Weekly Carousel:`,
          `Slide 1: ${f1}`,
          `Slide 2: ${f2}`,
          `Slide 3: ${f3}`,
          `Slide 4: ${f5}`,
          `${brand.cta}.`
        ].filter(Boolean).join('\n'),
        hashtags: brand.hashtags
      }
    ],
    newsletter: {
      subject: `${brand.name} Weekly Digest: ${brief.theme}`,
      previewText: `Verified product highlights, policy reminders, and notes from ${brand.name}.`,
      body: [
        'Hi there,',
        '',
        `Here is your verified weekly briefing on ${brief.theme}.`,
        '',
        '## Verified Highlights',
        f1 ? `- ${f1}` : '',
        f2 ? `- ${f2}` : '',
        f6 ? `- ${f6}` : '',
        newsletterUnsourced || (f5 ? `- ${f5}` : ''),
        '',
        '## Policy Snapshot',
        f3,
        f4,
        '',
        `CTA: ${brand.cta}.`,
        `— The ${brand.name} Team`
      ].filter((line) => line !== null).join('\n')
    }
  };
}

async function runWriter({ brand, brief, factSheet, logger, mode, apiKey, stressTestReviewer }) {
  const loadedSheet = await logger.wrap(
    'writer',
    'get_fact_sheet',
    { brandId: brand.id },
    () => factSheet,
    (res) => ({
      sourceIds: res.sourceIds,
      summary: `Loaded ${res.facts.length} citable fact(s) from ${res.sourceCount} verified source(s)`
    })
  );

  let generatedPack = null;
  let writerModel = 'offline-writer';

  if (mode === 'live' && apiKey) {
    try {
      const llmRes = await generateJsonWithGemini(
        [
          `You are a content writer for ${brand.name}.`,
          'You MUST cite every factual claim, price, percentage, or statistic inline with its exact [SRC-XX] tag from the supplied fact sheet.',
          'Never invent statistics or source IDs. Never use forbidden phrases.',
          'Return strict JSON with keys: blog {title, metaDescription, body}, socialPosts (array of 3 objects for LinkedIn, X under 280 chars, Instagram; each {platform, angle, copy, hashtags}), newsletter {subject, previewText, body}.'
        ].join(' '),
        JSON.stringify({
          brand: { name: brand.name, voice: brand.voice, cta: brand.cta, forbiddenPhrases: brand.forbiddenPhrases },
          brief,
          allowedSources: loadedSheet.sources
        }),
        apiKey
      );
      if (llmRes.data && llmRes.data.blog && Array.isArray(llmRes.data.socialPosts) && llmRes.data.socialPosts.length === 3 && llmRes.data.newsletter) {
        generatedPack = llmRes.data;
        writerModel = llmRes.model;
      }
    } catch {
      // Fall back to deterministic writer below
    }
  }

  const basePack = generatedPack || pickBrandCopy(brand, brief, loadedSheet, Boolean(stressTestReviewer));

  const blog = await logger.wrap(
    'writer',
    'draft_blog_post',
    { theme: brief.theme, brandId: brand.id, stressTestReviewer: Boolean(stressTestReviewer && !generatedPack) },
    () => basePack.blog,
    (res) => ({
      summary: `Drafted blog "${res.title}" (${res.body.split(/\s+/).length} words)`
    })
  );

  const socialPosts = await logger.wrap(
    'writer',
    'draft_social_posts',
    { platforms: ['LinkedIn', 'X', 'Instagram'], brandId: brand.id },
    () => basePack.socialPosts,
    (res) => ({
      summary: `Drafted ${res.length} social posts (${res.map((p) => p.platform).join(', ')})`
    })
  );

  const newsletter = await logger.wrap(
    'writer',
    'draft_newsletter',
    { subject: basePack.newsletter.subject, brandId: brand.id },
    () => basePack.newsletter,
    (res) => ({
      summary: `Drafted newsletter "${res.subject}"`
    })
  );

  const draft = {
    version: 'v1',
    model: writerModel,
    blog,
    socialPosts,
    newsletter
  };

  await logger.wrap(
    'writer',
    'save_draft_artifact',
    { version: 'v1', brandId: brand.id },
    () => ({ saved: true, version: 'v1' }),
    () => ({ summary: 'Saved v1 draft snapshot for Reviewer audit' })
  );

  return draft;
}

/**
 * Remediation pass triggered by the Reviewer when unsourced or flawed claims are caught.
 * Removes unsourced sentences and replaces misquoted metrics with exact verified facts.
 */
async function reviseDraft({ brand, draft, flaggedClaims, factSheet, logger }) {
  return logger.wrap(
    'writer',
    'revise_draft_from_review',
    { versionFrom: draft.version, versionTo: 'v2', flaggedCount: flaggedClaims.length },
    () => {
      const flaggedExcerpts = new Set(flaggedClaims.map((c) => c.excerpt.trim()));
      const source2 = (factSheet.sources || []).find((s) => s.id === 'SRC-02');
      const verifiedBundleLine = source2 && source2.keyFacts[2]
        ? `- ${source2.keyFacts[2].replace(/\.$/, '')} [SRC-02].`
        : null;

      function cleanText(text, isNewsletter = false) {
        const lines = String(text || '').split('\n');
        const kept = [];
        for (const line of lines) {
          const trimmed = line.trim();
          const normalized = trimmed.replace(/^[-*]\s+/, '').trim();
          const matchedFlag = flaggedClaims.find((flag) => {
            const ex = flag.excerpt.trim();
            return ex && (trimmed.includes(ex) || normalized === ex || ex.includes(normalized) && normalized.length > 20);
          });
          if (matchedFlag) {
            if (isNewsletter && matchedFlag.issueType === 'MISQUOTED_METRIC' && verifiedBundleLine) {
              kept.push(verifiedBundleLine);
            } else if (matchedFlag.issueType === 'MISQUOTED_METRIC' && matchedFlag.citedSources.length > 0) {
              const src = (factSheet.sources || []).find((s) => s.id === matchedFlag.citedSources[0]);
              if (src && src.keyFacts[2]) {
                kept.push(`- ${src.keyFacts[2]} [${src.id}]`);
              }
            }
            // Otherwise remove the unsourced sentence cleanly
            continue;
          }
          // Extra guard for exact excerpt removal inside multi-sentence paragraphs
          let updatedLine = line;
          for (const ex of flaggedExcerpts) {
            if (ex && updatedLine.includes(ex)) {
              updatedLine = updatedLine.replace(ex, '').replace(/\s{2,}/g, ' ').trim();
            }
          }
          if (updatedLine.trim() === '' && trimmed !== '') continue;
          kept.push(updatedLine);
        }
        return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      }

      const revised = {
        version: 'v2',
        model: draft.model,
        blog: {
          ...draft.blog,
          body: cleanText(draft.blog.body, false)
        },
        socialPosts: draft.socialPosts.map((post) => ({
          ...post,
          copy: cleanText(post.copy, false)
        })),
        newsletter: {
          ...draft.newsletter,
          body: cleanText(draft.newsletter.body, true)
        }
      };

      return revised;
    },
    () => ({
      sourceIds: factSheet.sourceIds,
      summary: `Revised draft v1 -> v2, remediating ${flaggedClaims.length} flagged claim(s)`
    })
  );
}

module.exports = { runWriter, reviseDraft };
