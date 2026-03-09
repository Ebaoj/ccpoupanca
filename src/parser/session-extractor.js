import { basename, dirname } from 'node:path';

/**
 * Extract structured session data from parsed JSONL events.
 * CRITICAL: deduplicates by message.id — only the FIRST event per id counts tokens.
 */
export function extractSession(events, filePath) {
  const seenMessageIds = new Set();
  const models = new Map();
  const filesEdited = new Map();
  const branches = new Set();
  const cwds = new Set();
  const userMessages = [];
  const toolResults = [];

  let sessionId = null;
  let projectDir = null;
  let startedAt = null;
  let endedAt = null;
  let primaryModel = null;
  let primaryModelTurns = 0;
  let turnCount = 0;
  let toolCallCount = 0;
  let compactCount = 0;

  const tokens = {
    input: 0,
    output: 0,
    cacheCreation: 0,
    cacheRead: 0,
    total: 0,
    cacheHitRate: 0,
  };

  for (const event of events) {
    // Track timestamps
    const ts = event.timestamp;
    if (ts) {
      if (!startedAt || ts < startedAt) startedAt = ts;
      if (!endedAt || ts > endedAt) endedAt = ts;
    }

    // Session ID from any event
    if (!sessionId && event.sessionId) {
      sessionId = event.sessionId;
    }

    // CWD tracking
    if (event.cwd) {
      cwds.add(event.cwd);
      if (!projectDir) projectDir = event.cwd;
    }

    // Git branch tracking
    if (event.gitBranch) {
      branches.add(event.gitBranch);
    }

    // Compact detection
    if (event.isCompactSummary === true) {
      compactCount++;
      continue;
    }

    // User messages
    if (event.type === 'user' && event.message?.role === 'user') {
      const content = event.message.content;
      let text = '';
      if (typeof content === 'string') {
        text = content;
      } else if (Array.isArray(content)) {
        // Could contain tool_result or text blocks
        for (const block of content) {
          if (block.type === 'text') {
            text += block.text;
          } else if (block.type === 'tool_result') {
            const toolContent = typeof block.content === 'string'
              ? block.content
              : Array.isArray(block.content)
                ? block.content.map(b => b.text || '').join('')
                : '';
            // Try to find tool name from the tool_use_id
            toolResults.push({
              toolName: block.tool_use_id || 'unknown',
              chars: toolContent.length,
            });
          }
        }
      }
      if (text) {
        userMessages.push({
          text,
          wordCount: text.split(/\s+/).filter(Boolean).length,
        });
      }
      continue;
    }

    // Assistant messages — token counting with dedup
    if (event.type === 'assistant' && event.message?.role === 'assistant') {
      const msgId = event.message.id;

      // CRITICAL: dedup by message.id — only count tokens from FIRST event
      if (msgId && seenMessageIds.has(msgId)) continue;
      if (msgId) seenMessageIds.add(msgId);

      turnCount++;

      // Model tracking
      const model = event.message.model;
      if (model) {
        const count = (models.get(model) || 0) + 1;
        models.set(model, count);
        if (count > primaryModelTurns) {
          primaryModel = model;
          primaryModelTurns = count;
        }
      }

      // Token accumulation
      const usage = event.message.usage;
      if (usage) {
        tokens.input += usage.input_tokens || 0;
        tokens.output += usage.output_tokens || 0;
        tokens.cacheCreation += usage.cache_creation_input_tokens || 0;
        tokens.cacheRead += usage.cache_read_input_tokens || 0;
      }

      // Content analysis — tool calls and file edits
      const content = event.message.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === 'tool_use') {
            toolCallCount++;
            const name = (block.name || '').toLowerCase();
            if (name.includes('edit') || name.includes('write')) {
              // Try to extract file path from input
              const file = block.input?.file_path || block.input?.path || 'unknown';
              filesEdited.set(file, (filesEdited.get(file) || 0) + 1);
            }
          }
        }
      }

      continue;
    }

    // Also check for compact in content (fallback)
    if (event.type === 'assistant' && event.message?.content) {
      const content = event.message.content;
      if (typeof content === 'string' && content.includes('compact summary')) {
        // Already counted above if isCompactSummary was set
      }
    }
  }

  // Final calculations
  tokens.total = tokens.input + tokens.output + tokens.cacheCreation + tokens.cacheRead;
  const denominator = tokens.input + tokens.cacheCreation + tokens.cacheRead;
  tokens.cacheHitRate = denominator > 0 ? tokens.cacheRead / denominator : 0;

  const start = startedAt ? new Date(startedAt) : null;
  const end = endedAt ? new Date(endedAt) : null;
  const durationMs = start && end ? end.getTime() - start.getTime() : 0;

  // Derive slug from filePath directory name
  const dirName = basename(dirname(filePath));
  const slug = dirName;
  const projectPath = projectDir || '';

  return {
    sessionId: sessionId || basename(filePath, '.jsonl'),
    projectDir: projectDir || '',
    projectPath,
    slug,
    filePath,
    startedAt,
    endedAt,
    durationMs,
    tokens,
    primaryModel,
    models,
    turnCount,
    toolCallCount,
    compactCount,
    hasCompact: compactCount > 0,
    filesEdited,
    branches,
    cwds,
    userMessages,
    toolResults,
  };
}
