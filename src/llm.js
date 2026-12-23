'use strict';

const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-flash'
];

async function generateJsonWithGemini(systemInstruction, userPrompt, apiKey) {
  let lastError = null;
  for (const model of MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(25000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.4
            }
          })
        }
      );
      if (!res.ok) {
        lastError = `${model} HTTP ${res.status}`;
        if (res.status === 503 || res.status === 429 || res.status === 404) continue;
        throw new Error(lastError);
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastError = `${model} empty response`;
        continue;
      }
      return {
        model,
        data: JSON.parse(text),
        usage: data.usageMetadata || {}
      };
    } catch (err) {
      lastError = `${model}: ${err && err.message ? err.message : 'request failed'}`;
    }
  }
  throw new Error(lastError || 'All Gemini models failed');
}

module.exports = { generateJsonWithGemini, MODELS };
