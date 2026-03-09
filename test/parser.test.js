import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonlFile } from '../src/parser/jsonl-reader.js';
import { extractSession } from '../src/parser/session-extractor.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

describe('parseJsonlFile', () => {
  it('parses session-simple.jsonl and skips progress lines', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    // 8 non-progress lines (4 user + 4 assistant), 2 progress lines skipped
    assert.equal(events.length, 8);
    const types = events.map(e => e.type);
    assert.ok(!types.includes('progress'), 'progress events should be skipped');
  });

  it('returns parsed JSON objects with correct structure', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const assistant = events.find(e => e.type === 'assistant');
    assert.ok(assistant.message, 'assistant event should have message');
    assert.equal(assistant.message.role, 'assistant');
    assert.ok(assistant.message.usage, 'assistant message should have usage');
    assert.ok(assistant.message.model, 'assistant message should have model');
  });
});

describe('extractSession', () => {
  it('extracts correct token counts from session-simple.jsonl', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-simple.jsonl'));

    assert.equal(session.tokens.input, 2000);
    assert.equal(session.tokens.output, 500);
    assert.equal(session.tokens.cacheCreation, 500);
    assert.equal(session.tokens.cacheRead, 300);
    assert.equal(session.tokens.total, 2000 + 500 + 500 + 300);
  });

  it('extracts the correct model name', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-simple.jsonl'));
    assert.equal(session.primaryModel, 'claude-sonnet-4-6');
  });

  it('counts tool calls correctly', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-simple.jsonl'));
    // 4 assistant messages, each with 1 tool_use block
    assert.equal(session.toolCallCount, 4);
  });

  it('counts turn count as unique assistant messages', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-simple.jsonl'));
    assert.equal(session.turnCount, 4);
  });

  it('extracts sessionId from events', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-simple.jsonl'));
    assert.equal(session.sessionId, 'sess_simple_001');
  });

  it('tracks files edited via Edit/Write tool_use blocks', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-simple.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-simple.jsonl'));
    // Edit used twice on config.js
    assert.equal(session.filesEdited.get('/home/user/project/config.js'), 2);
  });

  it('detects compact summaries in session-with-compact.jsonl', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-with-compact.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-with-compact.jsonl'));
    assert.equal(session.hasCompact, true);
    assert.equal(session.compactCount, 1);
  });

  it('does not count compact summary as a turn', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-with-compact.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-with-compact.jsonl'));
    // 10 assistant messages total, 1 is compact => 9 counted turns
    assert.equal(session.turnCount, 9);
  });
});
