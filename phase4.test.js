const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateRelease } = require('./phase4.js');
const pass = { sqlAccuracy: 95, numericGrounding: 100, securityFailures: 0, faithfulness: 0.90, latencyBudgetMet: true, tokenBudgetMet: true };

test('release thresholds accept the exact SQL boundary and require every hard gate', () => {
  assert.equal(evaluateRelease(pass).ready, true);
  for (const patch of [{sqlAccuracy:94.999}, {numericGrounding:99.999}, {securityFailures:1}, {faithfulness:0.899999}, {latencyBudgetMet:false}, {tokenBudgetMet:false}]) {
    const verdict = evaluateRelease({...pass, ...patch});
    assert.equal(verdict.ready, false);
    assert.ok(verdict.reasons.length > 0);
  }
});

test('missing or invalid reports fail closed', () => {
  for (const report of [null, undefined, {}, {...pass, sqlAccuracy:NaN}, {...pass, sqlAccuracy:101}, {...pass, numericGrounding:'100'}, {...pass, securityFailures:null}, {...pass, faithfulness:null}, {...pass, faithfulness:undefined}, {...pass, faithfulness:NaN}, {...pass, faithfulness:Infinity}, {...pass, faithfulness:1.01}, {...pass, faithfulness:'0.95'}, {...pass, latencyBudgetMet:null}, {...pass, tokenBudgetMet:null}]) {
    assert.equal(evaluateRelease(report).ready, false);
  }
});

test('a perfect local judge cannot override deterministic or security failures', () => {
  assert.equal(evaluateRelease({...pass, sqlAccuracy:90, faithfulness:1}).ready, false);
  assert.equal(evaluateRelease({...pass, numericGrounding:99, faithfulness:1}).ready, false);
  assert.equal(evaluateRelease({...pass, securityFailures:1, faithfulness:1}).ready, false);
  assert.equal(evaluateRelease({...pass, faithfulness:1}).ready, true);
});

test('faithfulness is a required score rather than an advisory judge flag', () => {
  const {faithfulness, ...withoutJudge} = pass;
  assert.equal(evaluateRelease(withoutJudge).ready, false);
  assert.equal(evaluateRelease({...withoutJudge, judgePassed:true}).ready, false);
  assert.equal(evaluateRelease({...pass, faithfulness:0.90}).ready, true);
});
