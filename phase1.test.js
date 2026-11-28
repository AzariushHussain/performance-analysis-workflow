const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateCosts } = require('./phase1.js');

test('T4 serverless is the only compute tier, with unrounded INR conversion', () => {
  const { tiers, embeddings } = calculateCosts(3, 22, 60, false);
  assert.equal(embeddings, false);
  assert.deepEqual(Object.keys(tiers), ['serverless']);
  assert.ok(Math.abs(tiers.serverless.usd - 66 * 0.93) < 1e-9);
  assert.ok(Math.abs(tiers.serverless.inr - 66 * 0.93 * 85) < 1e-9);
});

test('embedding threshold and documents add $10 once, even with zero GPU hours', () => {
  assert.equal(calculateCosts(0, 22, 80, false).tiers.serverless.usd, 0);
  for (const [kpis, documents] of [[81, false], [60, true], [200, true]]) {
    const result = calculateCosts(0, 22, kpis, documents);
    assert.equal(result.embeddings, true);
    Object.values(result.tiers).forEach(cost => assert.deepEqual(cost, { usd: 10, inr: 850 }));
  }
});

test('fractional hours, maximum inputs, and invalid values', () => {
  assert.equal(calculateCosts(0.5, 1, 10, false).tiers.serverless.usd, 0.465);
  assert.ok(Number.isFinite(calculateCosts(24, 31, 200, true).tiers.serverless.inr));
  for (const inputs of [[-1,22,60,false], [25,22,60,false], [NaN,22,60,false], [3,0,60,false], [3,32,60,false], [3,1.5,60,false], [3,22,-1,false], [3,22,60,'yes']]) {
    assert.throws(() => calculateCosts(...inputs), RangeError);
  }
});
