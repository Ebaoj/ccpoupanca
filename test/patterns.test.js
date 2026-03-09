import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonlFile } from '../src/parser/jsonl-reader.js';
import { extractSession } from '../src/parser/session-extractor.js';
import { detectPatterns } from '../src/analyzers/pattern-detector.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

describe('detectPatterns', () => {
  it('detects at least 5 patterns from session-all-patterns.jsonl', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-all-patterns.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-all-patterns.jsonl'));

    // Build the messages and contexts arrays that detectPatterns expects
    const messages = [];
    const contexts = [];

    for (const event of events) {
      if (event.cwd || event.gitBranch) {
        contexts.push({ cwd: event.cwd, branch: event.gitBranch });
      }

      if (event.type === 'user' && event.message?.role === 'user') {
        const content = event.message.content;
        let text = '';
        const toolResultsList = [];
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'text') text += block.text;
            if (block.type === 'tool_result') {
              const trContent = typeof block.content === 'string' ? block.content : '';
              toolResultsList.push({ content: trContent });
            }
          }
        }
        messages.push({ role: 'user', text, toolResults: toolResultsList });
      }

      if (event.type === 'assistant' && event.message?.role === 'assistant') {
        const content = event.message.content;
        let text = '';
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'text') text += block.text;
          }
        }
        messages.push({ role: 'assistant', text });
      }
    }

    // Enrich session with messages and contexts for pattern detection
    const sessionData = {
      ...session,
      messages,
      contexts,
    };

    const patterns = detectPatterns(sessionData);
    const patternIds = patterns.map(p => p.id);

    // P1: >50 turns without compact
    assert.ok(patternIds.includes('P1'), 'should detect P1: long session without compact');

    // P2: input/output ratio >10:1 (255000/2550 = 100:1)
    assert.ok(patternIds.includes('P2'), 'should detect P2: inflated context');

    // P5: same file edited 3+ times (app.js edited 4 times)
    assert.ok(patternIds.includes('P5'), 'should detect P5: rework');

    // P7: branch/cwd change without compact
    assert.ok(patternIds.includes('P7'), 'should detect P7: no clear between tasks');

    // P4: vague prompts (many <15 word messages + clarification)
    assert.ok(patternIds.includes('P4'), 'should detect P4: vague prompts');

    assert.ok(patterns.length >= 5, `should detect at least 5 patterns, got ${patterns.length}`);
  });

  it('each pattern has required fields (id, name, severity, tip)', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-all-patterns.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-all-patterns.jsonl'));

    const messages = [];
    const contexts = [];
    for (const event of events) {
      if (event.cwd || event.gitBranch) {
        contexts.push({ cwd: event.cwd, branch: event.gitBranch });
      }
      if (event.type === 'user' && event.message?.role === 'user') {
        const content = event.message.content;
        let text = '';
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'text') text += block.text;
          }
        }
        messages.push({ role: 'user', text, toolResults: [] });
      }
      if (event.type === 'assistant' && event.message?.role === 'assistant') {
        const content = event.message.content;
        let text = '';
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'text') text += block.text;
          }
        }
        messages.push({ role: 'assistant', text });
      }
    }

    const sessionData = { ...session, messages, contexts };
    const patterns = detectPatterns(sessionData);

    for (const pattern of patterns) {
      assert.ok(pattern.id, `pattern should have id: ${JSON.stringify(pattern)}`);
      assert.ok(pattern.name, `pattern should have name: ${JSON.stringify(pattern)}`);
      assert.ok(pattern.severity, `pattern should have severity: ${JSON.stringify(pattern)}`);
      assert.ok(pattern.tip, `pattern should have tip: ${JSON.stringify(pattern)}`);
      assert.ok(['low', 'medium', 'high'].includes(pattern.severity),
        `severity should be low/medium/high, got: ${pattern.severity}`);
    }
  });

  it('returns empty array for clean session with no patterns', () => {
    const cleanSession = {
      turnCount: 10,
      hasCompact: true,
      tokens: { input: 5000, output: 2000, cacheCreation: 0, cacheRead: 0 },
      messages: [],
      filesEdited: new Map(),
      toolCalls: new Map(),
      contexts: [],
    };

    const patterns = detectPatterns(cleanSession);
    assert.equal(patterns.length, 0, 'clean session should trigger no patterns');
  });
});
