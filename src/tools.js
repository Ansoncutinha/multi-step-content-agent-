'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');

function readJson(fileName) {
  const fullPath = path.join(DATA_DIR, fileName);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function loadBrands() {
  return readJson('brands.json');
}

function loadSources() {
  return readJson('sources.json');
}

function getBrandProfile(brandId) {
  const brands = loadBrands();
  const normalized = String(brandId || 'shopzone').toLowerCase().trim();
  const brand = brands.find((b) => b.id === normalized);
  if (!brand) {
    throw new Error(`Unknown brand "${brandId}". Available: ${brands.map((b) => b.id).join(', ')}`);
  }
  return brand;
}

function getContentCalendar(brandId, weekOf) {
  const brand = getBrandProfile(brandId);
  const week = weekOf || brand.defaultWeekOf;
  return {
    brandId: brand.id,
    weekOf: week,
    theme: brand.defaultTheme,
    schedule: [
      { day: 'Monday', channel: 'Blog', deliverable: 'Long-form blog draft (SEO-ready)' },
      { day: 'Tuesday', channel: 'LinkedIn', deliverable: 'Social Post #1 (Insight-led)' },
      { day: 'Wednesday', channel: 'X', deliverable: 'Social Post #2 (Concise tip <= 280 chars)' },
      { day: 'Thursday', channel: 'Instagram', deliverable: 'Social Post #3 (Carousel caption + hook)' },
      { day: 'Friday', channel: 'Newsletter', deliverable: 'Weekly email digest with CTA' }
    ]
  };
}

function searchKnowledgeBase(query, brandId) {
  const allSources = loadSources();
  const terms = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9%$]+/)
    .filter((t) => t.length >= 2);

  const scored = allSources
    .filter((src) => !brandId || src.brandId === brandId)
    .map((src) => {
      const haystack = `${src.title} ${src.publisher} ${src.keyFacts.join(' ')} ${(src.keywords || []).join(' ')}`.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (haystack.includes(term)) score += 1;
      }
      return { src, score };
    })
    .filter((item) => terms.length === 0 || item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map(({ src, score }) => ({
    id: src.id,
    title: src.title,
    publisher: src.publisher,
    url: src.url,
    publishedDate: src.publishedDate,
    relevanceScore: score,
    keyFacts: src.keyFacts,
    verified: src.verified
  }));
}

function fetchProductCatalog(brandId) {
  const brand = getBrandProfile(brandId);
  return {
    brandId: brand.id,
    brandName: brand.name,
    productCount: brand.catalog.length,
    products: brand.catalog
  };
}

function fetchStorePolicies(brandId) {
  const brand = getBrandProfile(brandId);
  return {
    brandId: brand.id,
    brandName: brand.name,
    policies: brand.policies
  };
}

function verifySourceRecord(sourceId) {
  const allSources = loadSources();
  const match = allSources.find((s) => s.id === sourceId);
  if (!match) {
    return { sourceId, verified: false, status: 'NOT_FOUND' };
  }
  return {
    sourceId: match.id,
    title: match.title,
    publisher: match.publisher,
    url: match.url,
    publishedDate: match.publishedDate,
    verified: Boolean(match.verified),
    status: match.verified ? 'VERIFIED' : 'UNVERIFIED'
  };
}

function compileFactSheet(sourceIds, brandId) {
  const allSources = loadSources();
  const uniqueIds = [...new Set(sourceIds)];
  const matched = allSources.filter((s) => uniqueIds.includes(s.id) && (!brandId || s.brandId === brandId));
  const facts = [];
  for (const src of matched) {
    for (const fact of src.keyFacts) {
      facts.push({
        sourceId: src.id,
        publisher: src.publisher,
        text: fact
      });
    }
  }
  return {
    brandId,
    sourceCount: matched.length,
    sourceIds: matched.map((s) => s.id),
    sources: matched.map((s) => ({
      id: s.id,
      title: s.title,
      publisher: s.publisher,
      url: s.url,
      publishedDate: s.publishedDate,
      verified: s.verified,
      keyFacts: s.keyFacts
    })),
    facts
  };
}

module.exports = {
  loadBrands,
  loadSources,
  getBrandProfile,
  getContentCalendar,
  searchKnowledgeBase,
  fetchProductCatalog,
  fetchStorePolicies,
  verifySourceRecord,
  compileFactSheet
};
