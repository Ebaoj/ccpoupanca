/**
 * Detect usage patterns that indicate potential cost waste.
 * Each pattern returns { id, name, severity, description, evidence, tip }.
 */

/**
 * @param {object} sessionData - Parsed session data
 * @param {number} sessionData.turnCount
 * @param {boolean} sessionData.hasCompact
 * @param {{ input: number, output: number, cacheCreation?: number, cacheRead?: number }} sessionData.tokens
 * @param {Array<{ role: string, text?: string, toolResults?: Array<{ content: string }> }>} sessionData.messages
 * @param {Map<string, number>|object} sessionData.filesEdited - file path → edit count
 * @param {Map<string, number>|object} sessionData.toolCalls - tool name → call count
 * @param {Array<{ branch?: string, cwd?: string }>} [sessionData.contexts]
 * @returns {Array<{ id: string, name: string, severity: string, description: string, evidence: string, tip: string }>}
 */
export function detectPatterns(sessionData) {
  const patterns = [];
  const detectors = [
    detectLongSessionNoCompact,
    detectInflatedContext,
    detectVerboseToolOutput,
    detectVaguePrompts,
    detectRework,
    detectIdleTools,
    detectNoClearBetweenTasks,
    detectHighThinkingSimpleTask,
  ];

  for (const detector of detectors) {
    const result = detector(sessionData);
    if (result) patterns.push(result);
  }

  return patterns;
}

// P1: Long session without /compact (>50 turns without hasCompact)
function detectLongSessionNoCompact(s) {
  if (s.turnCount > 50 && !s.hasCompact) {
    return {
      id: 'P1',
      name: 'Long session without /compact',
      severity: 'high',
      description: 'Session exceeded 50 turns without using /compact, causing inflated context and repeated cache misses.',
      evidence: `${s.turnCount} turns without /compact`,
      tip: 'Use /compact every 30-50 turns to summarize context, reduce token usage, and improve cache hit rates.',
    };
  }
  return null;
}

// P2: Inflated context (input/output ratio >10:1)
function detectInflatedContext(s) {
  const { input, output } = s.tokens;
  if (output === 0) return null;
  const ratio = input / output;
  if (ratio > 10) {
    return {
      id: 'P2',
      name: 'Inflated context',
      severity: 'medium',
      description: 'Input tokens vastly exceed output tokens, suggesting the model is re-reading large contexts without producing proportional output.',
      evidence: `Input/output ratio: ${ratio.toFixed(1)}:1 (${input.toLocaleString()} input / ${output.toLocaleString()} output)`,
      tip: 'Break large tasks into smaller sessions or use /compact to reduce context size before continuing.',
    };
  }
  return null;
}

// P3: Verbose tool output (any toolResult >15000 chars)
function detectVerboseToolOutput(s) {
  const toolResults = s.toolResults || [];
  const largeResults = toolResults.filter(tr => tr.chars > 15000);
  if (largeResults.length > 0) {
    const worst = largeResults.sort((a, b) => b.chars - a.chars)[0];
    return {
      id: 'P3',
      name: 'Verbose tool output',
      severity: 'medium',
      description: 'Tool returned very large output, wasting input tokens on context that may not be fully used.',
      evidence: `${largeResults.length} tool result(s) >15,000 chars (worst: ${worst.chars.toLocaleString()} chars from ${worst.toolName})`,
      tip: 'Use targeted searches (grep with specific patterns, read with line ranges) instead of dumping entire files.',
    };
  }
  return null;
}

// P4: Vague prompts (user message <15 words + multiple short messages)
function detectVaguePrompts(s) {
  const userMessages = s.userMessages || [];
  const vagueMessages = userMessages.filter(m => m.wordCount > 0 && m.wordCount < 15);

  if (vagueMessages.length >= 3 && vagueMessages.length >= userMessages.length * 0.5) {
    return {
      id: 'P4',
      name: 'Vague prompts',
      severity: 'low',
      description: 'Multiple short user prompts may lead to clarification rounds, wasting tokens on back-and-forth.',
      evidence: `${vagueMessages.length}/${userMessages.length} prompts had <15 words`,
      tip: 'Write detailed prompts upfront: include file paths, expected behavior, and constraints to avoid clarification loops.',
    };
  }
  return null;
}

// P5: Rework (same file edited 3+ times)
function detectRework(s) {
  const filesEdited = s.filesEdited || {};
  const entries = filesEdited instanceof Map
    ? [...filesEdited.entries()]
    : Object.entries(filesEdited);

  const reworkFiles = entries.filter(([, count]) => count >= 3);

  if (reworkFiles.length > 0) {
    const examples = reworkFiles
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([file, count]) => `${file} (${count}x)`)
      .join(', ');
    return {
      id: 'P5',
      name: 'Rework detected',
      severity: 'high',
      description: 'Same files were edited 3+ times, indicating rework from unclear requirements or iterative fixes.',
      evidence: `Files with 3+ edits: ${examples}`,
      tip: 'Describe the full desired outcome before starting. Include examples, edge cases, and test criteria to reduce iterations.',
    };
  }
  return null;
}

// P6: Idle MCP/tools — detected when session has many tool calls but most are
// the same few tools (suggesting unused tools are loaded in system prompt)
function detectIdleTools(s) {
  // This pattern is hard to detect from logs alone since we can't see the system prompt.
  // We approximate: if session has high input tokens but very few unique tools used
  // relative to what Claude Code typically loads.
  if (s.toolCallCount > 10 && s.tokens.input > 30000) {
    // Count unique tool names from toolResults
    const toolNames = new Set((s.toolResults || []).map(t => t.toolName));
    // Claude Code loads ~20+ tools. If only 2-3 are used, there may be waste.
    if (toolNames.size <= 3 && s.toolCallCount > 10) {
      return {
        id: 'P6',
        name: 'Potentially idle tools',
        severity: 'low',
        description: 'Session used very few unique tools despite high token usage, suggesting unused MCP servers may be inflating the system prompt.',
        evidence: `Only ${toolNames.size} unique tool(s) used across ${s.toolCallCount} calls`,
        tip: 'Disable unused MCP servers for sessions that do not need them to reduce system prompt size.',
      };
    }
  }
  return null;
}

// P7: No /clear between tasks (change of branch or cwd without compact in between)
function detectNoClearBetweenTasks(s) {
  const branches = s.branches instanceof Set ? s.branches : new Set(Object.keys(s.branches || {}));
  const cwds = s.cwds instanceof Set ? s.cwds : new Set(Object.keys(s.cwds || {}));

  const contextSwitches = (branches.size > 1 ? branches.size - 1 : 0) + (cwds.size > 1 ? cwds.size - 1 : 0);

  if (contextSwitches > 0 && !s.hasCompact) {
    return {
      id: 'P7',
      name: 'No /clear between tasks',
      severity: 'medium',
      description: 'Context switched (branch or directory changed) without /compact or /clear, carrying stale context forward.',
      evidence: `${branches.size} branch(es), ${cwds.size} working dir(s) without /compact`,
      tip: 'Use /clear or /compact when switching between tasks or branches to avoid paying for irrelevant context.',
    };
  }
  return null;
}

// P8: High extended thinking for simple task (input >50000 but turnCount <5)
function detectHighThinkingSimpleTask(s) {
  if (s.tokens.input > 50000 && s.turnCount < 5) {
    return {
      id: 'P8',
      name: 'High token usage for simple task',
      severity: 'low',
      description: 'Large token input for a very short session, suggesting over-loaded context for a simple request.',
      evidence: `${s.tokens.input.toLocaleString()} input tokens in only ${s.turnCount} turns`,
      tip: 'For quick questions, start a fresh session or use /clear to avoid loading heavy context from prior tasks.',
    };
  }
  return null;
}
