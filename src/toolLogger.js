'use strict';

/**
 * Structured logger that records every tool call made by every agent stage
 * with step number, timing, arguments, result summary, source IDs, and status.
 */
class ToolLogger {
  constructor(runId) {
    this.runId = runId;
    this.entries = [];
  }

  record({ agent, tool, args = {}, result, status = 'OK', durationMs = 0, sourceIds = [], summary = '' }) {
    const entry = {
      step: this.entries.length + 1,
      runId: this.runId,
      timestamp: new Date().toISOString(),
      agent,
      tool,
      status,
      durationMs: Number(durationMs.toFixed(2)),
      args,
      sourceIds: Array.isArray(sourceIds) ? [...new Set(sourceIds)] : [],
      summary: summary || summarizeResult(result)
    };
    this.entries.push(entry);
    return entry;
  }

  async wrap(agent, tool, args, fn, metaExtractor = null) {
    const startedAt = performance.now();
    try {
      const result = await fn();
      const durationMs = performance.now() - startedAt;
      const meta = typeof metaExtractor === 'function' ? metaExtractor(result) || {} : {};
      this.record({
        agent,
        tool,
        args,
        result,
        status: meta.status || 'OK',
        durationMs,
        sourceIds: meta.sourceIds || [],
        summary: meta.summary || summarizeResult(result)
      });
      return result;
    } catch (err) {
      const durationMs = performance.now() - startedAt;
      this.record({
        agent,
        tool,
        args,
        result: null,
        status: 'ERROR',
        durationMs,
        summary: err && err.message ? err.message : 'Tool execution failed'
      });
      throw err;
    }
  }

  getAll() {
    return this.entries.map((entry) => ({ ...entry }));
  }

  getSummary() {
    const byAgent = {};
    const byStatus = {};
    let totalDurationMs = 0;
    for (const entry of this.entries) {
      byAgent[entry.agent] = (byAgent[entry.agent] || 0) + 1;
      byStatus[entry.status] = (byStatus[entry.status] || 0) + 1;
      totalDurationMs += entry.durationMs;
    }
    return {
      totalCalls: this.entries.length,
      totalDurationMs: Number(totalDurationMs.toFixed(2)),
      byAgent,
      byStatus
    };
  }
}

function summarizeResult(result) {
  if (result === null || result === undefined) return 'No data returned';
  if (typeof result === 'string') {
    return result.length > 140 ? `${result.slice(0, 137)}...` : result;
  }
  if (Array.isArray(result)) return `Returned ${result.length} item(s)`;
  if (typeof result === 'object') {
    if (typeof result.summary === 'string') return result.summary;
    const keys = Object.keys(result);
    return `Returned object with keys: ${keys.slice(0, 6).join(', ')}`;
  }
  return String(result);
}

module.exports = { ToolLogger };
