import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calcCost, PRICING } from '../src/pricing.js';

describe('calcCost', () => {
  it('calculates correct cost for claude-sonnet-4-6', () => {
    const tokens = { input: 1_000_000, output: 1_000_000, cacheCreation: 0, cacheRead: 0 };
    const result = calcCost(tokens, 'claude-sonnet-4-6');
    // input: 1M * $3/MTok = $3, output: 1M * $15/MTok = $15
    assert.equal(result.inputCost, 3);
    assert.equal(result.outputCost, 15);
    assert.equal(result.cacheCost, 0);
    assert.equal(result.totalCost, 18);
  });

  it('calculates correct cost for claude-opus-4-6', () => {
    const tokens = { input: 1_000_000, output: 1_000_000, cacheCreation: 0, cacheRead: 0 };
    const result = calcCost(tokens, 'claude-opus-4-6');
    // input: 1M * $15/MTok = $15, output: 1M * $75/MTok = $75
    assert.equal(result.inputCost, 15);
    assert.equal(result.outputCost, 75);
    assert.equal(result.totalCost, 90);
  });

  it('calculates correct cost for claude-haiku-4-5-20251001', () => {
    const tokens = { input: 1_000_000, output: 1_000_000, cacheCreation: 0, cacheRead: 0 };
    const result = calcCost(tokens, 'claude-haiku-4-5-20251001');
    // input: 1M * $0.80/MTok = $0.80, output: 1M * $4/MTok = $4
    assert.ok(Math.abs(result.inputCost - 0.80) < 0.001);
    assert.equal(result.outputCost, 4);
    assert.ok(Math.abs(result.totalCost - 4.80) < 0.001);
  });

  it('includes cache creation and read costs', () => {
    const tokens = { input: 500_000, output: 200_000, cacheCreation: 1_000_000, cacheRead: 1_000_000 };
    const result = calcCost(tokens, 'claude-sonnet-4-6');
    // input: 0.5M * $3 = $1.5
    // output: 0.2M * $15 = $3
    // cacheCreation: 1M * $3.75 = $3.75
    // cacheRead: 1M * $0.30 = $0.30
    assert.ok(Math.abs(result.inputCost - 1.5) < 0.001);
    assert.equal(result.outputCost, 3);
    assert.ok(Math.abs(result.cacheCost - 4.05) < 0.001);
    assert.ok(Math.abs(result.totalCost - 8.55) < 0.001);
  });

  it('returns zero cost for zero tokens', () => {
    const tokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };
    const result = calcCost(tokens, 'claude-sonnet-4-6');
    assert.equal(result.inputCost, 0);
    assert.equal(result.outputCost, 0);
    assert.equal(result.cacheCost, 0);
    assert.equal(result.totalCost, 0);
  });

  it('uses fallback sonnet pricing for unknown model', () => {
    const tokens = { input: 1_000_000, output: 1_000_000, cacheCreation: 0, cacheRead: 0 };
    const resultUnknown = calcCost(tokens, 'claude-unknown-model-99');
    const resultSonnet = calcCost(tokens, 'claude-sonnet-4-6');
    assert.equal(resultUnknown.inputCost, resultSonnet.inputCost);
    assert.equal(resultUnknown.outputCost, resultSonnet.outputCost);
    assert.equal(resultUnknown.totalCost, resultSonnet.totalCost);
  });

  it('PRICING map contains expected models', () => {
    assert.ok(PRICING.has('claude-opus-4-6'));
    assert.ok(PRICING.has('claude-sonnet-4-6'));
    assert.ok(PRICING.has('claude-sonnet-4-5-20250929'));
    assert.ok(PRICING.has('claude-haiku-4-5-20251001'));
  });
});
