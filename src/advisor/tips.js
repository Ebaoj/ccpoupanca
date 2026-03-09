/**
 * Generate prioritized tips based on detected patterns and session data.
 * NEVER suggests changing models - only workflow optimizations.
 */

/**
 * @param {Array<{ id: string, name: string, severity: string }>} allPatterns
 * @param {Array<object>} allSessions
 * @returns {Array<{ priority: number, tip: string, estimatedSavings: string, category: string, howTo: string }>}
 */
export function generateTips(allPatterns, allSessions) {
  const patternFreq = {};
  for (const p of allPatterns) {
    patternFreq[p.id] = (patternFreq[p.id] || 0) + 1;
  }

  const totalSessions = allSessions.length || 1;

  // Estimate total spend for savings calculation
  const totalTokens = allSessions.reduce((sum, s) => {
    return sum + (s.tokens?.input || 0) + (s.tokens?.output || 0);
  }, 0);

  const tips = [];

  // P1: Long session without compact
  if (patternFreq['P1']) {
    const freq = patternFreq['P1'];
    const pct = Math.round((freq / totalSessions) * 100);
    tips.push({
      priority: 1,
      tip: 'Use /compact regularly in long sessions',
      estimatedSavings: `~${Math.min(30, pct)}% input token reduction on affected sessions`,
      category: 'context-management',
      howTo: 'Run /compact every 30-50 turns. This summarizes the conversation, reducing context size and improving cache efficiency. Detected in ' + freq + ' session(s).',
    });
  }

  // P2: Inflated context
  if (patternFreq['P2']) {
    const freq = patternFreq['P2'];
    tips.push({
      priority: 2,
      tip: 'Break large tasks into smaller, focused sessions',
      estimatedSavings: '~20-40% input token reduction',
      category: 'context-management',
      howTo: 'Instead of one massive session, use /clear between distinct tasks. Start fresh sessions for unrelated work. Detected in ' + freq + ' session(s).',
    });
  }

  // P5: Rework
  if (patternFreq['P5']) {
    const freq = patternFreq['P5'];
    tips.push({
      priority: 3,
      tip: 'Provide complete requirements upfront to avoid rework',
      estimatedSavings: '~15-25% fewer output tokens from reduced iterations',
      category: 'prompt-quality',
      howTo: 'Include expected behavior, edge cases, file paths, and test criteria in your initial prompt. Use CLAUDE.md for project conventions. Detected in ' + freq + ' session(s).',
    });
  }

  // P3: Verbose tool output
  if (patternFreq['P3']) {
    const freq = patternFreq['P3'];
    tips.push({
      priority: 4,
      tip: 'Use targeted searches instead of reading entire files',
      estimatedSavings: '~10-20% input token reduction',
      category: 'workflow',
      howTo: 'Prefer grep with specific patterns and read with line ranges over cat/head of entire files. Add .claudeignore for large generated files. Detected in ' + freq + ' session(s).',
    });
  }

  // P7: No clear between tasks
  if (patternFreq['P7']) {
    const freq = patternFreq['P7'];
    tips.push({
      priority: 5,
      tip: 'Use /clear when switching between tasks or branches',
      estimatedSavings: '~15-25% context reduction per task switch',
      category: 'context-management',
      howTo: 'Before switching to a different branch or directory, run /clear or /compact to drop irrelevant context. Detected in ' + freq + ' session(s).',
    });
  }

  // P4: Vague prompts
  if (patternFreq['P4']) {
    const freq = patternFreq['P4'];
    tips.push({
      priority: 6,
      tip: 'Write detailed prompts to avoid clarification loops',
      estimatedSavings: '~5-10% fewer wasted turns',
      category: 'prompt-quality',
      howTo: 'Include what, where, and why in your prompts. Specify file paths, expected output, and constraints. Avoid one-liners for complex tasks. Detected in ' + freq + ' session(s).',
    });
  }

  // P6: Idle tools
  if (patternFreq['P6']) {
    const freq = patternFreq['P6'];
    tips.push({
      priority: 7,
      tip: 'Disable unused MCP servers to reduce system prompt size',
      estimatedSavings: '~5-10% input token reduction from smaller system prompt',
      category: 'tool-usage',
      howTo: 'Review your MCP server list with `claude mcp list` and remove servers not relevant to current work. Each MCP tool adds to the system prompt. Detected in ' + freq + ' session(s).',
    });
  }

  // P8: High thinking for simple task
  if (patternFreq['P8']) {
    const freq = patternFreq['P8'];
    tips.push({
      priority: 8,
      tip: 'Start fresh sessions for quick questions',
      estimatedSavings: '~10-15% input token reduction on simple queries',
      category: 'workflow',
      howTo: 'For quick one-off questions, open a new session or use /clear first to avoid loading heavy context from prior work. Detected in ' + freq + ' session(s).',
    });
  }

  // Sort by estimated impact (priority, lower = higher impact)
  tips.sort((a, b) => a.priority - b.priority);

  // Return top 5
  return tips.slice(0, 5);
}
