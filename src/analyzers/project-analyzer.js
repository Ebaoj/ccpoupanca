/**
 * Aggregate session data by project.
 */

import { calcCost } from '../pricing.js';

/**
 * @param {Array<object>} sessions - Array of sessionData objects
 * @returns {{ totalTokens: object, totalCost: number, avgScore: number, patterns: object, topSessions: Array, costByModel: object }}
 */
export function analyzeProject(sessions) {
  const totalTokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };
  let totalCost = 0;
  let scoreSum = 0;
  let scoredCount = 0;
  const patternCounts = {};
  const costByModel = {};

  for (const session of sessions) {
    // Aggregate tokens
    totalTokens.input += session.tokens?.input || 0;
    totalTokens.output += session.tokens?.output || 0;
    totalTokens.cacheCreation += session.tokens?.cacheCreation || 0;
    totalTokens.cacheRead += session.tokens?.cacheRead || 0;

    // Calculate cost per session
    const model = session.primaryModel || 'claude-sonnet-4-6';
    const cost = calcCost(session.tokens || {}, model);
    totalCost += cost.totalCost;

    // Cost by model
    if (!costByModel[model]) {
      costByModel[model] = { sessions: 0, cost: 0, tokens: 0 };
    }
    costByModel[model].sessions++;
    costByModel[model].cost += cost.totalCost;
    costByModel[model].tokens += (session.tokens?.input || 0) + (session.tokens?.output || 0);

    // Aggregate scores
    if (session.score != null) {
      scoreSum += session.score;
      scoredCount++;
    }

    // Aggregate patterns
    const sessionPatterns = session.patterns || [];
    for (const p of sessionPatterns) {
      if (!patternCounts[p.id]) {
        patternCounts[p.id] = { id: p.id, name: p.name, severity: p.severity, count: 0 };
      }
      patternCounts[p.id].count++;
    }
  }

  const avgScore = scoredCount > 0 ? Math.round(scoreSum / scoredCount) : 0;

  // Top 10 most expensive sessions
  const topSessions = sessions
    .map(session => {
      const model = session.primaryModel || 'claude-sonnet-4-6';
      const cost = calcCost(session.tokens || {}, model);
      return { ...session, cost: cost.totalCost };
    })
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 10);

  return {
    totalTokens,
    totalCost,
    avgScore,
    patterns: patternCounts,
    topSessions,
    costByModel,
  };
}
