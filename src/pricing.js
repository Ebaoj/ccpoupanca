/**
 * Pricing table and cost calculation for Claude models.
 * Prices in USD per million tokens (MTok).
 */

export const PRICING = new Map([
  ['claude-opus-4-6', {
    input: 15,
    output: 75,
    cacheCreation: 18.75,
    cacheRead: 1.50,
  }],
  ['claude-sonnet-4-6', {
    input: 3,
    output: 15,
    cacheCreation: 3.75,
    cacheRead: 0.30,
  }],
  ['claude-sonnet-4-5-20250929', {
    input: 3,
    output: 15,
    cacheCreation: 3.75,
    cacheRead: 0.30,
  }],
  ['claude-haiku-4-5-20251001', {
    input: 0.80,
    output: 4,
    cacheCreation: 1,
    cacheRead: 0.08,
  }],
]);

/**
 * Calculate cost for a token usage object.
 * @param {{ input: number, output: number, cacheCreation?: number, cacheRead?: number }} tokens
 * @param {string} model - Model ID (must exist in PRICING)
 * @returns {{ inputCost: number, outputCost: number, cacheCost: number, totalCost: number }}
 */
export function calcCost(tokens, model) {
  const prices = PRICING.get(model);
  if (!prices) {
    // Fallback to sonnet pricing for unknown models
    const fallback = PRICING.get('claude-sonnet-4-6');
    return calcCostWithPrices(tokens, fallback);
  }
  return calcCostWithPrices(tokens, prices);
}

function calcCostWithPrices(tokens, prices) {
  const inputCost = (tokens.input || 0) / 1_000_000 * prices.input;
  const outputCost = (tokens.output || 0) / 1_000_000 * prices.output;
  const cacheCreationCost = (tokens.cacheCreation || 0) / 1_000_000 * prices.cacheCreation;
  const cacheReadCost = (tokens.cacheRead || 0) / 1_000_000 * prices.cacheRead;
  const cacheCost = cacheCreationCost + cacheReadCost;
  const totalCost = inputCost + outputCost + cacheCost;

  return { inputCost, outputCost, cacheCost, totalCost };
}
