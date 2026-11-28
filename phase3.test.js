const test = require('node:test');
const assert = require('node:assert/strict');
const { queryPath, inspectExampleSummary, verificationExample } = require('./phase3.js');

test('SQL-only queries summarize then verify independently, with a direct SQL table route', () => {
  for (const domain of ['FIN', 'HR', 'MNA']) {
    for (const hybrid of [false, true]) {
      const result = queryPath('verified', domain, hybrid);
      assert.equal(result.domain, domain);
      assert.equal(result.mode, hybrid ? 'hybrid_top_5_8' : 'prefix_cache_under_80');
      assert.equal(result.status, 'VERIFIED');
      for (const node of ['views', 'summary', 'verify', 'answer', 'privacy', 'tracing', 'logs', 'worm', 'siem']) assert.ok(result.nodes.includes(node));
      assert.ok(!result.nodes.includes('python'));
      for (const edge of ['views-summary', 'summary-verify', 'views-answer', 'input-privacy', 'sql-privacy', 'verify-privacy', 'privacy-tracing', 'tracing-logs', 'verify-answer']) assert.ok(result.edges.includes(edge));
      assert.ok(!result.edges.includes('verify-summary'));
      assert.ok(!result.edges.includes('summary-answer'));
    }
  }
});

test('guardrail failures stop downstream execution while retaining reached audit events', () => {
  const cases = [
    ['input-blocked', ['context', 'model', 'sql', 'views', 'summary', 'verify'], ['input-privacy']],
    ['sql-blocked', ['views', 'summary', 'verify'], ['input-privacy', 'sql-privacy']]
  ];
  for (const [scenario, absent, auditEdges] of cases) {
    const result = queryPath(scenario, 'MNA', false);
    for (const node of [...absent, 'answer']) assert.ok(!result.nodes.includes(node));
    for (const edge of auditEdges) assert.ok(result.edges.includes(edge));
    assert.ok(!result.edges.includes('verify-answer'));
    assert.ok(result.nodes.includes('worm'));
  }
});

test('every telemetry route masks before OTel capture and Azure export; Phoenix stays future-only', () => {
  for (const scenario of ['verified', 'retry', 'output-blocked', 'input-blocked', 'sql-blocked']) {
    const result = queryPath(scenario, 'HR', false);
    for (const edge of ['privacy-tracing', 'tracing-logs', 'logs-worm', 'logs-siem']) assert.ok(result.edges.includes(edge));
    assert.ok(!result.nodes.includes('phoenix'));
    assert.ok(!result.edges.includes('tracing-phoenix'));
    for (const source of ['input', 'sql', 'verify']) {
      assert.equal(result.edges.includes(`${source}-privacy`), result.nodes.includes(source));
      assert.ok(!result.edges.includes(`${source}-logs`));
      assert.ok(!result.edges.includes(`${source}-tracing`));
    }
  }
});

test('one retry is highlighted; a second failure still delivers the direct SQL table', () => {
  const retry = queryPath('retry', 'FIN', false);
  assert.ok(retry.edges.includes('verify-summary'));
  assert.ok(retry.edges.includes('verify-answer'));
  const closed = queryPath('output-blocked', 'FIN', false);
  assert.equal(closed.status, 'TABLE ONLY');
  assert.ok(closed.edges.includes('verify-summary'));
  assert.ok(closed.edges.includes('views-answer'));
  assert.ok(!closed.edges.includes('verify-answer'));
  for (const node of ['answer', 'verify', 'logs', 'worm']) assert.ok(closed.nodes.includes(node));
});

test('numeric example normalizes formatting, catches hallucinations, and respects tolerance', () => {
  assert.deepEqual(inspectExampleSummary('₹42.0 Cr, 68.4%, 7.2 pp, +60.5, 2 rows in 2,026.').unsupported, []);
  assert.deepEqual(inspectExampleSummary('62.1% margin, up 9.5% QoQ').unsupported, [62.1, 9.5]);
  assert.deepEqual(inspectExampleSummary('68.45%').unsupported, []);
  assert.deepEqual(inspectExampleSummary('68.451%').unsupported, [68.451]);
  assert.deepEqual(inspectExampleSummary('−68.4% in 2026.01, with 2.01 rows').unsupported, [-68.4, 2026.01, 2.01]);
  assert.equal(inspectExampleSummary('₹60.5 Cr, 68.4%').numbers[0].text, '60.5');
});

test('bounded retry never returns failed prose or changes the verified table', () => {
  const pass = verificationExample('verified');
  const retry = verificationExample('retry');
  const closed = verificationExample('output-blocked');
  assert.equal(pass.attempts, 1);
  assert.equal(pass.retry, null);
  assert.equal(pass.numeric_grounding_verified, true);
  assert.equal(retry.attempts, 2);
  assert.deepEqual(retry.first.unsupported, [62.1, 9.5]);
  assert.equal(retry.numeric_grounding_verified, true);
  assert.equal(retry.narrative_summary, pass.narrative_summary);
  assert.equal(closed.attempts, 2);
  assert.equal(closed.numeric_grounding_verified, false);
  assert.equal(closed.narrative_summary, null);
  assert.deepEqual(closed.retry.unsupported, [62.1]);
  assert.deepEqual(closed.verified_table, pass.verified_table);
  assert.deepEqual(retry.verified_table, pass.verified_table);
  assert.throws(() => verificationExample('unknown'), RangeError);
});

test('unknown scenarios and invalid context are rejected', () => {
  assert.throws(() => queryPath('unknown', 'FIN', false), RangeError);
  assert.throws(() => queryPath('verified', 'OTHER', false), RangeError);
  assert.throws(() => queryPath('verified', 'FIN', 'yes'), RangeError);
});
