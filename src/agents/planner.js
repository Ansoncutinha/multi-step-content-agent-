'use strict';

const { getBrandProfile, getContentCalendar } = require('../tools');
const { generateJsonWithGemini } = require('../llm');

async function runPlanner({ brandId, weekOf, customTheme, logger, mode, apiKey }) {
  const brand = await logger.wrap(
    'planner',
    'get_brand_profile',
    { brandId },
    () => getBrandProfile(brandId),
    (res) => ({ summary: `Loaded brand profile for ${res.name} (${res.industry})` })
  );

  const calendar = await logger.wrap(
    'planner',
    'get_content_calendar',
    { brandId: brand.id, weekOf: weekOf || brand.defaultWeekOf },
    () => getContentCalendar(brand.id, weekOf),
    (res) => ({ summary: `Loaded 5-day calendar for week of ${res.weekOf}` })
  );

  const chosenTheme = customTheme && customTheme.trim() ? customTheme.trim() : calendar.theme;

  const brief = await logger.wrap(
    'planner',
    'create_content_brief',
    { brandId: brand.id, theme: chosenTheme, channels: brand.channels },
    async () => {
      if (mode === 'live' && apiKey) {
        try {
          const llmRes = await generateJsonWithGemini(
            'You are a senior content strategist. Return strict JSON with keys: theme, objective, blogOutline (array of 3-4 short section headings), socialAngles (object with linkedin, x, instagram), newsletterAngle, researchQuestions (array of 3-4 short questions).',
            `Brand: ${brand.name} (${brand.industry}). Audience: ${brand.audience}. Voice: ${brand.voice}. Theme: ${chosenTheme}. Week of: ${calendar.weekOf}.`,
            apiKey
          );
          if (llmRes.data && Array.isArray(llmRes.data.blogOutline)) {
            return {
              ...llmRes.data,
              model: llmRes.model,
              weekOf: calendar.weekOf,
              deliverables: ['1 Blog Draft', '3 Social Posts (LinkedIn, X, Instagram)', '1 Newsletter'],
              schedule: calendar.schedule
            };
          }
        } catch {
          // Gracefully fall back to deterministic brief below
        }
      }

      return {
        model: 'offline-planner',
        weekOf: calendar.weekOf,
        theme: chosenTheme,
        objective: `Publish a cohesive, source-verified weekly content pack for ${brand.name} that helps ${brand.audience.charAt(0).toLowerCase()}${brand.audience.slice(1).replace(/\.$/, '')} make confident decisions.`,
        deliverables: ['1 Blog Draft', '3 Social Posts (LinkedIn, X, Instagram)', '1 Newsletter'],
        blogOutline: [
          `Why clarity matters when evaluating ${brand.name}'s core setup`,
          'Verified specs, pricing, and stock transparency',
          'Policies that reduce buyer friction (returns, shipping, bundles)',
          'Practical pre-purchase checklist + next step'
        ],
        socialAngles: {
          linkedin: 'Operational insight backed by real numbers from verified sources',
          x: 'Crisp, scannable stat/tip under 280 characters with clear takeaway',
          instagram: 'Visual carousel caption highlighting key comparison points and CTA'
        },
        newsletterAngle: 'Weekly buyer digest pairing the featured guide, quick verified picks, and policy reminders.',
        researchQuestions: [
          `What are the current verified product prices, specs, and stock statuses for ${brand.name}?`,
          `What exact return, shipping, and bundle discount terms apply for ${brand.name}?`,
          'What verified customer/lab notes support this week’s theme?',
          'Which concrete numbers can be cited verbatim by the Writer?'
        ],
        schedule: calendar.schedule
      };
    },
    (res) => ({
      summary: `Created brief for "${res.theme}" with ${res.researchQuestions.length} research questions (${res.model})`
    })
  );

  return { brand, calendar, brief };
}

module.exports = { runPlanner };
