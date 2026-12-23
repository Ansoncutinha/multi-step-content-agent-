'use strict';

/**
 * Deterministic claim extractor & source verifier.
 * Catches:
 * - MISSING_CITATION: factual/numeric/attribution claim with no [SRC-XX] tag
 * - INVALID_SOURCE_ID: [SRC-XX] tag not present in the Researcher's verified fact sheet
 * - MISQUOTED_METRIC: numeric stat/price/percentage doesn't appear in cited source facts
 * - UNSUPPORTED_SUPERLATIVE: hype/research phrase without matching evidence in cited source
 * - BRAND_VOICE: forbidden phrase from brand profile
 * - PLATFORM_LIMIT: social post exceeds channel character limit (e.g., X <= 280 chars)
 */

const CITATION_RE = /\[(SRC-\d+)\]/g;
const PRICE_RE = /\$\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\$\d+(?:\.\d{1,2})?/g;
const PERCENT_RE = /\b\d+(?:\.\d+)?%/g;
const QUANTITY_RE = /(?<!\$)\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?\s*(?:GB|TB|MB|ml|kg|g|°C|days?|hours?|tickets?|buyers?|customers?|readers?|percent|x\s+faster|times\s+faster)\b/gi;

const AUTHORITY_HYPE_PATTERNS = [
  { regex: /\bstudies?\s+show\b/i, label: 'Unattributed study reference ("studies show")' },
  { regex: /\bresearch\s+(?:shows|proves|finds|found)\b/i, label: 'Unattributed research claim' },
  { regex: /\baccording\s+to\s+(?:a|an|recent|industry)\s+(?:survey|study|report)\b/i, label: 'Unattributed survey/report reference' },
  { regex: /\bindustry\s+average\b/i, label: 'Industry benchmark claim' },
  { regex: /\b#1\b|\bnumber\s+one\b/i, label: 'Ranking claim (#1)' },
  { regex: /\bmost\s+trusted\b|\bbest-selling\b|\bfastest-growing\b|\bfastest\b/i, label: 'Superlative claim' },
  { regex: /\bguaranteed\b|\bproven\s+to\b/i, label: 'Absolute guarantee/proof claim' },
  { regex: /\b(?:surveyed|polled)\s+\d+/i, label: 'Survey sample claim' },
  { regex: /\bcustomers?\s+report\b|\bbuyers?\s+report\b/i, label: 'Customer reporting claim' }
];

const IGNORE_NUMBER_SNIPPETS = new Set([
  '1.', '2.', '3.', '4.', '5.', '2026', '28l', '3l', 'm3', '15', '13', '2', '3'
]);

function normalizeToken(token) {
  return String(token || '')
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoSentences(text) {
  const cleaned = String(text || '').replace(/\r\n/g, '\n');
  const rawLines = cleaned.split('\n');
  const sentences = [];
  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;
    // Skip markdown headings and pure tag lines
    if (/^#{1,6}\s/.test(line)) continue;
    if (/^(?:Hashtags|CTA|Subject|Preview Text|Meta Description|Platform|Angle):/i.test(line)) continue;
    const stripped = line.replace(/^[-*]\s+/, '').replace(/^\d+\.\s+/, '');
    // Split on sentence punctuation without breaking decimals like $1,240.16 or 1.2kg
    const parts = stripped.split(/(?<=[.!?])(?<!\d\.)(?:\s+(?=[A-Z0-9"'(])|$)|(?<=\])\s+(?=[A-Z0-9"'(])/);
    for (const part of parts) {
      const s = part.trim();
      if (s.length >= 12) sentences.push(s);
    }
  }
  return sentences;
}

function extractCitations(sentence) {
  const ids = [];
  let match;
  CITATION_RE.lastIndex = 0;
  while ((match = CITATION_RE.exec(sentence)) !== null) {
    ids.push(match[1]);
  }
  return [...new Set(ids)];
}

function extractNumericClaims(sentence) {
  const withoutCitations = sentence.replace(CITATION_RE, '');
  const tokens = [];

  for (const m of withoutCitations.matchAll(PRICE_RE)) {
    tokens.push({ kind: 'price', raw: m[0], norm: normalizeToken(m[0]) });
  }
  for (const m of withoutCitations.matchAll(PERCENT_RE)) {
    tokens.push({ kind: 'percent', raw: m[0], norm: normalizeToken(m[0]) });
  }
  for (const m of withoutCitations.matchAll(QUANTITY_RE)) {
    const raw = m[0].trim();
    if (IGNORE_NUMBER_SNIPPETS.has(raw.toLowerCase())) continue;
    tokens.push({ kind: 'quantity', raw, norm: normalizeToken(raw) });
  }

  // Deduplicate by normalized string
  const seen = new Set();
  return tokens.filter((t) => {
    if (seen.has(t.norm)) return false;
    seen.add(t.norm);
    return true;
  });
}

function extractClaimsFromPack(pack) {
  const segments = [
    { asset: 'Blog Draft', text: pack.blog ? `${pack.blog.body}` : '' },
    ...((pack.socialPosts || []).map((post, idx) => ({
      asset: `Social #${idx + 1} (${post.platform})`,
      text: post.copy || ''
    }))),
    { asset: 'Newsletter', text: pack.newsletter ? `${pack.newsletter.body}` : '' }
  ];

  const extracted = [];
  let idCounter = 1;

  for (const seg of segments) {
    const sentences = splitIntoSentences(seg.text);
    for (const sentence of sentences) {
      const citations = extractCitations(sentence);
      const numericClaims = extractNumericClaims(sentence);
      const hypeHits = AUTHORITY_HYPE_PATTERNS.filter((p) => p.regex.test(sentence)).map((p) => p.label);

      const isFactualClaim = numericClaims.length > 0 || hypeHits.length > 0 || citations.length > 0;
      if (!isFactualClaim) continue;

      extracted.push({
        claimId: `CLM-${String(idCounter++).padStart(2, '0')}`,
        asset: seg.asset,
        sentence,
        citations,
        numericClaims,
        hypeHits
      });
    }
  }

  return extracted;
}

function buildSourceIndex(factSheet) {
  const index = new Map();
  for (const src of (factSheet && factSheet.sources) || []) {
    const combinedRaw = (src.keyFacts || []).join(' ');
    const combinedNorm = normalizeToken(combinedRaw);
    index.set(src.id, {
      ...src,
      combinedRaw,
      combinedNorm
    });
  }
  return index;
}

function verifyClaim(claim, sourceIndex) {
  const { citations, numericClaims, hypeHits } = claim;

  // Case 1: Factual claim has no citation at all
  if (citations.length === 0) {
    const reason = numericClaims.length > 0
      ? `Contains specific claim(s) (${numericClaims.map((n) => n.raw).join(', ')}) with no [SRC-XX] citation.`
      : `Contains attribution/superlative claim (${hypeHits.join('; ')}) with no [SRC-XX] citation.`;
    return {
      claimId: claim.claimId,
      asset: claim.asset,
      excerpt: claim.sentence,
      status: 'FLAGGED',
      issueType: numericClaims.length > 0 ? 'MISSING_CITATION' : 'UNSUPPORTED_CLAIM',
      severity: 'HIGH',
      citedSources: [],
      reason,
      suggestedFix: 'Remove this unsourced claim or replace it with a verified fact and inline [SRC-XX] citation from the fact sheet.'
    };
  }

  // Case 2: One or more cited source IDs do not exist in the verified fact sheet
  const invalidIds = citations.filter((id) => !sourceIndex.has(id));
  if (invalidIds.length > 0) {
    return {
      claimId: claim.claimId,
      asset: claim.asset,
      excerpt: claim.sentence,
      status: 'FLAGGED',
      issueType: 'INVALID_SOURCE_ID',
      severity: 'HIGH',
      citedSources: citations,
      reason: `Cites unknown/unverified source ID(s): ${invalidIds.join(', ')}.`,
      suggestedFix: `Replace ${invalidIds.join(', ')} with a verified source ID from the Researcher fact sheet or drop the claim.`
    };
  }

  // Case 3: Valid source ID(s), verify numeric metrics appear in cited source facts
  const combinedSourceNorm = citations.map((id) => sourceIndex.get(id).combinedNorm).join(' | ');
  const combinedSourceRaw = citations.map((id) => sourceIndex.get(id).combinedRaw).join(' | ');
  const unmatchedNumbers = numericClaims.filter((tok) => {
    const coreNumber = tok.norm.replace(/^\$/, '').replace(/\s+/g, '');
    if (combinedSourceNorm.includes(tok.norm)) return false;
    if (combinedSourceNorm.replace(/\s+/g, '').includes(tok.norm.replace(/\s+/g, ''))) return false;
    // Allow matching "30-day" against "30 days" and singular/plural units
    if (tok.kind === 'quantity') {
      const numOnlyMatch = coreNumber.match(/^\d+(?:\.\d+)?/);
      if (numOnlyMatch) {
        const num = numOnlyMatch[0];
        const unit = coreNumber.slice(num.length);
        if (unit.startsWith('day') && new RegExp(`\\b${num}[-\\s]?days?\\b`, 'i').test(combinedSourceRaw)) return false;
        if (unit.startsWith('hour') && new RegExp(`\\b${num}[-\\s]?hours?\\b`, 'i').test(combinedSourceRaw)) return false;
        if (unit.startsWith('ticket') && new RegExp(`\\b${num.replace(/,/g, ',?')}\\b.*ticket`, 'i').test(combinedSourceRaw)) return false;
      }
    }
    return true;
  });

  if (unmatchedNumbers.length > 0) {
    return {
      claimId: claim.claimId,
      asset: claim.asset,
      excerpt: claim.sentence,
      status: 'FLAGGED',
      issueType: 'MISQUOTED_METRIC',
      severity: 'HIGH',
      citedSources: citations,
      reason: `Value(s) [${unmatchedNumbers.map((u) => u.raw).join(', ')}] do not match cited source(s) ${citations.join(', ')}.`,
      suggestedFix: `Double-check exact figures in ${citations.join(', ')} and update the sentence to match verbatim.`
    };
  }

  // Case 4: Valid citation but contains unverified superlative / absolute guarantee
  if (hypeHits.length > 0) {
    const lowerSrc = combinedSourceNorm;
    const unsupported = hypeHits.some((label) => {
      if (label.includes('#1') && !lowerSrc.includes('#1') && !lowerSrc.includes('number one')) return true;
      if (label.includes('Superlative') && !/(?:fastest|best-selling|most trusted)/.test(lowerSrc)) return true;
      if (label.includes('Absolute') && !/(?:guaranteed|proven)/.test(lowerSrc)) return true;
      if (label.includes('study') && !/(?:study|studies)/.test(lowerSrc)) return true;
      if (label.includes('survey') && !/(?:survey|poll)/.test(lowerSrc)) return true;
      return false;
    });
    if (unsupported) {
      return {
        claimId: claim.claimId,
        asset: claim.asset,
        excerpt: claim.sentence,
        status: 'FLAGGED',
        issueType: 'UNSUPPORTED_SUPERLATIVE',
        severity: 'MEDIUM',
        citedSources: citations,
        reason: `Uses unsupported framing (${hypeHits.join('; ')}) not backed by ${citations.join(', ')}.`,
        suggestedFix: 'Tone down superlative language to match only what the cited source explicitly states.'
      };
    }
  }

  return {
    claimId: claim.claimId,
    asset: claim.asset,
    excerpt: claim.sentence,
    status: 'VERIFIED',
    issueType: null,
    severity: null,
    citedSources: citations,
    reason: `Matched against ${citations.join(', ')}.`,
    suggestedFix: null
  };
}

function checkBrandAndChannels(pack, brand) {
  const issues = [];
  const allTexts = [
    { asset: 'Blog Draft', text: `${pack.blog.title}\n${pack.blog.body}` },
    ...pack.socialPosts.map((p, i) => ({ asset: `Social #${i + 1} (${p.platform})`, text: p.copy })),
    { asset: 'Newsletter', text: `${pack.newsletter.subject}\n${pack.newsletter.body}` }
  ];

  for (const item of allTexts) {
    const lower = item.text.toLowerCase();
    for (const phrase of brand.forbiddenPhrases || []) {
      if (lower.includes(phrase.toLowerCase())) {
        issues.push({
          asset: item.asset,
          issueType: 'BRAND_VOICE',
          severity: 'MEDIUM',
          excerpt: phrase,
          reason: `Contains forbidden brand phrase "${phrase}".`,
          suggestedFix: `Remove "${phrase}" and keep copy practical and evidence-backed.`
        });
      }
    }
  }

  // Check deliverable count
  if (!pack.blog || !pack.blog.body) {
    issues.push({ asset: 'Blog Draft', issueType: 'MISSING_DELIVERABLE', severity: 'HIGH', excerpt: '', reason: 'Blog draft is missing.', suggestedFix: 'Generate a blog draft.' });
  }
  if (!Array.isArray(pack.socialPosts) || pack.socialPosts.length !== 3) {
    issues.push({ asset: 'Social Posts', issueType: 'MISSING_DELIVERABLE', severity: 'HIGH', excerpt: '', reason: `Expected 3 social posts, found ${Array.isArray(pack.socialPosts) ? pack.socialPosts.length : 0}.`, suggestedFix: 'Provide exactly 3 social posts.' });
  }
  if (!pack.newsletter || !pack.newsletter.body) {
    issues.push({ asset: 'Newsletter', issueType: 'MISSING_DELIVERABLE', severity: 'HIGH', excerpt: '', reason: 'Newsletter is missing.', suggestedFix: 'Generate a newsletter.' });
  }

  // Check X character limit (ignoring inline citation brackets for published post preview)
  for (const [idx, post] of (pack.socialPosts || []).entries()) {
    if (/^x\b|^twitter\b/i.test(post.platform || '')) {
      const cleanCopy = post.copy.replace(/\s*\[SRC-\d+\]/g, '').trim();
      if (cleanCopy.length > 280) {
        issues.push({
          asset: `Social #${idx + 1} (${post.platform})`,
          issueType: 'PLATFORM_LIMIT',
          severity: 'MEDIUM',
          excerpt: `${cleanCopy.length} chars (limit 280)`,
          reason: 'X post exceeds the 280-character limit.',
          suggestedFix: 'Trim the post to 280 characters or fewer.'
        });
      }
    }
  }

  return issues;
}

module.exports = {
  extractClaimsFromPack,
  buildSourceIndex,
  verifyClaim,
  checkBrandAndChannels,
  extractCitations
};
