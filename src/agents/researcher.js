'use strict';

const {
  searchKnowledgeBase,
  fetchProductCatalog,
  fetchStorePolicies,
  verifySourceRecord,
  compileFactSheet
} = require('../tools');

async function runResearcher({ brand, brief, logger }) {
  const discoveredIds = new Set();

  // Search knowledge base using focused queries from the Planner's brief
  const queries = [
    brief.theme,
    `${brand.name} specs price stock`,
    `${brand.name} return shipping bundle policy`
  ];

  for (const query of queries) {
    const hits = await logger.wrap(
      'researcher',
      'search_knowledge_base',
      { query, brandId: brand.id },
      () => searchKnowledgeBase(query, brand.id),
      (res) => ({
        sourceIds: res.map((r) => r.id),
        summary: `Found ${res.length} matching source(s) for "${query.slice(0, 48)}"`
      })
    );
    for (const hit of hits) discoveredIds.add(hit.id);
  }

  // Fallback: ensure all brand sources are discovered even for unusual custom themes
  if (discoveredIds.size < 2) {
    const allHits = await logger.wrap(
      'researcher',
      'search_knowledge_base',
      { query: '', brandId: brand.id },
      () => searchKnowledgeBase('', brand.id),
      (res) => ({
        sourceIds: res.map((r) => r.id),
        summary: `Loaded ${res.length} verified brand source(s)`
      })
    );
    for (const hit of allHits) discoveredIds.add(hit.id);
  }

  const catalog = await logger.wrap(
    'researcher',
    'fetch_product_catalog',
    { brandId: brand.id },
    () => fetchProductCatalog(brand.id),
    (res) => ({
      summary: `Fetched ${res.productCount} catalog item(s) for ${res.brandName}`
    })
  );

  const policies = await logger.wrap(
    'researcher',
    'fetch_store_policies',
    { brandId: brand.id },
    () => fetchStorePolicies(brand.id),
    (res) => ({
      summary: `Fetched verified returns, shipping & bundle policies for ${res.brandName}`
    })
  );

  const verifiedIds = [];
  for (const sourceId of [...discoveredIds].sort()) {
    const check = await logger.wrap(
      'researcher',
      'verify_source_url',
      { sourceId },
      () => verifySourceRecord(sourceId),
      (res) => ({
        sourceIds: [res.sourceId],
        status: res.verified ? 'OK' : 'WARN',
        summary: `${res.sourceId} (${res.status}): ${res.title || 'Unknown source'}`
      })
    );
    if (check.verified) verifiedIds.push(check.sourceId);
  }

  const factSheet = await logger.wrap(
    'researcher',
    'compile_fact_sheet',
    { sourceIds: verifiedIds, brandId: brand.id },
    () => compileFactSheet(verifiedIds, brand.id),
    (res) => ({
      sourceIds: res.sourceIds,
      summary: `Compiled ${res.facts.length} verified fact(s) from ${res.sourceCount} source(s)`
    })
  );

  return { catalog, policies, factSheet };
}

module.exports = { runResearcher };
