/**
 * Analyze a session and produce an efficiency score 0-100.
 */

/**
 * @param {object} sessionData
 * @returns {{ score: number, factors: Array<{ name: string, weight: number, value: number, weighted: number }>, grade: string }}
 */
export function analyzeSession(sessionData) {
  const factors = [
    { name: 'cacheHitRate', weight: 25, value: scoreCacheHitRate(sessionData) },
    { name: 'compactUsage', weight: 20, value: scoreCompactUsage(sessionData) },
    { name: 'outputRatio', weight: 20, value: scoreOutputRatio(sessionData) },
    { name: 'reworkRate', weight: 15, value: scoreReworkRate(sessionData) },
    { name: 'promptClarity', weight: 10, value: scorePromptClarity(sessionData) },
    { name: 'toolEfficiency', weight: 10, value: scoreToolEfficiency(sessionData) },
  ];

  for (const f of factors) {
    f.weighted = Math.round(f.value * f.weight / 100);
  }

  const score = factors.reduce((sum, f) => sum + f.weighted, 0);
  const grade = scoreToGrade(score);

  return { score, factors, grade };
}

function scoreToGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

// Cache hit rate: higher = better, 100 if >70%
function scoreCacheHitRate(s) {
  const { cacheRead = 0, input = 0 } = s.tokens;
  const totalInput = input + cacheRead;
  if (totalInput === 0) return 50; // no data, neutral
  const hitRate = cacheRead / totalInput;
  if (hitRate >= 0.7) return 100;
  // Linear scale from 0% → 0 to 70% → 100
  return Math.round((hitRate / 0.7) * 100);
}

// Compact usage score
function scoreCompactUsage(s) {
  if (s.hasCompact && s.turnCount > 20) return 100;
  if (s.turnCount <= 20) return 50; // short session, compact not needed
  if (s.turnCount > 50 && !s.hasCompact) return 0;
  // Between 20-50 turns without compact
  if (!s.hasCompact) return 30;
  return 70; // has compact but short session
}

// Output ratio: output/(input+output), ideal 15-30%
function scoreOutputRatio(s) {
  const { input = 0, output = 0 } = s.tokens;
  const total = input + output;
  if (total === 0) return 50;
  const ratio = output / total;
  if (ratio >= 0.15 && ratio <= 0.30) return 100;
  if (ratio < 0.15) {
    // Too input-heavy
    return Math.round((ratio / 0.15) * 100);
  }
  // ratio > 0.30, slightly less efficient but not terrible
  if (ratio <= 0.50) return 80;
  return 60;
}

// Rework rate: fewer reworks = better score
function scoreReworkRate(s) {
  const filesEdited = s.filesEdited || {};
  const entries = filesEdited instanceof Map
    ? [...filesEdited.entries()]
    : Object.entries(filesEdited);

  if (entries.length === 0) return 100;

  const totalEdits = entries.reduce((sum, [, count]) => sum + count, 0);
  const reworkEdits = entries
    .filter(([, count]) => count >= 3)
    .reduce((sum, [, count]) => sum + (count - 1), 0);

  if (totalEdits === 0) return 100;
  const reworkRatio = reworkEdits / totalEdits;
  return Math.round(Math.max(0, (1 - reworkRatio) * 100));
}

// Prompt clarity: avg words per user message, ideal 20-80 words
function scorePromptClarity(s) {
  const userMessages = s.userMessages || [];
  if (userMessages.length === 0) return 50;

  const avgWords = userMessages.reduce((sum, m) => sum + (m.wordCount || 0), 0) / userMessages.length;

  if (avgWords >= 20 && avgWords <= 80) return 100;
  if (avgWords < 20) {
    return Math.round(Math.max(20, (avgWords / 20) * 100));
  }
  if (avgWords <= 150) return 70;
  return 40;
}

// Tool efficiency: ratio of tool calls vs total turns
function scoreToolEfficiency(s) {
  const totalCalls = s.toolCallCount || 0;
  if (s.turnCount === 0) return 50;
  if (totalCalls === 0) return 50;

  const ratio = totalCalls / s.turnCount;
  if (ratio >= 1 && ratio <= 3) return 100;
  if (ratio < 1) return Math.round(ratio * 100);
  if (ratio <= 5) return 80;
  return 60;
}
