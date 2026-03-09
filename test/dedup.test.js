import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonlFile } from '../src/parser/jsonl-reader.js';
import { extractSession } from '../src/parser/session-extractor.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

describe('deduplication', () => {
  it('counts tokens exactly once per unique message.id', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-with-dedup.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-with-dedup.jsonl'));

    // msg_dup_01 appears 3 times but tokens counted once: input=500, output=100, cacheCreation=50, cacheRead=30
    // msg_a11 appears once: input=600, output=150, cacheCreation=80, cacheRead=40
    assert.equal(session.tokens.input, 1100, 'input tokens should be deduplicated');
    assert.equal(session.tokens.output, 250, 'output tokens should be deduplicated');
    assert.equal(session.tokens.cacheCreation, 130, 'cache creation tokens should be deduplicated');
    assert.equal(session.tokens.cacheRead, 70, 'cache read tokens should be deduplicated');
  });

  it('counts turnCount as unique assistant messages only', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-with-dedup.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-with-dedup.jsonl'));

    // 2 unique assistant messages: msg_dup_01 (counted once) + msg_a11
    assert.equal(session.turnCount, 2);
  });

  it('counts tool calls only from first occurrence of duplicated messages', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-with-dedup.jsonl'));
    const session = extractSession(events, join(FIXTURES, 'session-with-dedup.jsonl'));

    // msg_dup_01 has 1 tool_use (Read), msg_a11 has 1 tool_use (Edit) = 2 total
    assert.equal(session.toolCallCount, 2);
  });

  it('would triple-count tokens without dedup logic', async () => {
    const events = await parseJsonlFile(join(FIXTURES, 'session-with-dedup.jsonl'));

    // Count raw assistant events (before dedup)
    const rawAssistantEvents = events.filter(e => e.type === 'assistant' && e.message?.role === 'assistant');
    assert.equal(rawAssistantEvents.length, 4, 'raw file has 4 assistant events (3 dupes + 1 unique)');

    // But extracted session should only have 2 turns
    const session = extractSession(events, join(FIXTURES, 'session-with-dedup.jsonl'));
    assert.equal(session.turnCount, 2, 'after dedup only 2 unique turns');
  });
});
