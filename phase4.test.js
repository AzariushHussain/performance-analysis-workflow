const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateRelease } = require('./phase4.js');
const pass = { sqlAccuracy: 95, numericGrounding: 100, securityFailures: 0, latencyBudgetMet: true, tokenBudgetMet: true };

test('release thresholds accept the exact SQL boundary and require every hard gate', () => {
  assert.equal(evaluateRelease(pass).ready, true);
  for (const patch of [{sqlAccuracy:94.999}, {numericGrounding:99.999}, {securityFailures:1}, {latencyBudgetMet:false}, {tokenBudgetMet:false}]) {
    const verdict = evaluateRelease({...pass, ...patch});
    assert.equal(verdict.ready, false);
    assert.ok(verdict.reasons.length > 0);
  }
});

test('missing or invalid reports fail closed', () => {
  for (const report of [null, undefined, {}, {...pass, sqlAccuracy:NaN}, {...pass, sqlAccuracy:101}, {...pass, numericGrounding:'100'}, {...pass, securityFailures:null}, {...pass, latencyBudgetMet:null}, {...pass, tokenBudgetMet:null}]) {
    assert.equal(evaluateRelease(report).ready, false);
  }
});

test('an optional model judge cannot override deterministic or security failures', () => {
  assert.equal(evaluateRelease({...pass, judgePassed:false}).ready, true);
  assert.equal(evaluateRelease({...pass, sqlAccuracy:90, judgePassed:true}).ready, false);
  assert.equal(evaluateRelease({...pass, securityFailures:1, judgePassed:true}).ready, false);
});
