# Multi-Step Content Agent (Quest 1)

A zero-dependency Node.js multi-step content agent (**planner → researcher → writer → reviewer**) that produces a source-verified weekly content pack for your chosen brand (**ShopZone** by default, plus **TrailPeak** and **RoastCraft**):

- **1 Blog Draft** (SEO title, meta description, structured sections, inline `[SRC-XX]` citations)
- **3 Social Posts** (LinkedIn, X ≤ 280 chars, Instagram carousel caption)
- **1 Newsletter** (subject line, preview text, featured guide, verified picks, policy reminder, CTA)

Every single tool call across all four agents is logged, and the **Reviewer** audits every factual claim against the Researcher's verified sources — catching missing citations, invalid/hallucinated source IDs, misquoted metrics, unsupported superlatives, forbidden brand phrases, and X character limit violations — then triggers an automatic **v1 → v2 remediation pass** and re-verifies the final pack.

## Pipeline Architecture

1. **Planner (`planner`)**: `get_brand_profile` → `get_content_calendar` → `create_content_brief`
2. **Researcher (`researcher`)**: `search_knowledge_base` → `fetch_product_catalog` → `fetch_store_policies` → `verify_source_url` → `compile_fact_sheet`
3. **Writer (`writer`)**: `get_fact_sheet` → `draft_blog_post` → `draft_social_posts` → `draft_newsletter` → `save_draft_artifact` (and `revise_draft_from_review` when triggered by Reviewer)
4. **Reviewer (`reviewer`)**: `extract_claims` → `verify_claims_against_sources` → `check_brand_voice` → `request_revision` → (re-verify v2) → `finalize_review_verdict` → `export_content_pack`

## Generated Outputs (`exports/`)

- `exports/weekly_content_pack.md` — Publication-ready weekly content pack + Reviewer Audit + full Tool Call Log table
- `exports/weekly_content_pack.json` — Complete structured run artifact (brief, sources, v1 draft, v2 final, review, tool logs)
- `exports/tool_call_log.json` & `exports/tool_call_log.jsonl` — Every logged tool call with step number, timestamp, agent, tool, args, status, duration (ms), source IDs, and summary
- `exports/reviewer_report.json` — Pass 1 catches and Pass 2 re-verification verdict

## Quick Start

```bash
cd multi-step-content-agent

# Run the agent in CLI and generate exports/
npm run generate

# Run deterministic offline mode
npm run generate:offline

# Choose another brand or disable the reviewer stress test
node src/run.js --brand trailpeak
node src/run.js --brand roastcraft
node src/run.js --no-stress-test

# Start the interactive web dashboard (http://localhost:3080)
npm start

# Run automated tests
npm test
```

## Optional Live Gemini Mode

Copy `.env.example` to `.env` and add `GEMINI_API_KEY` to generate briefs and drafts with Gemini (`gemini-3.5-flash-lite` fallback chain). Even in live mode, the deterministic Reviewer audits every claim against the Researcher's verified sources and blocks unsourced claims.
