const test = require('node:test');
const assert = require('node:assert/strict');
const { reviewPath } = require('./phase2.js');

test('pending, rejected, and self-approval paths never publish or sync', () => {
  for (const outcome of ['pending', 'rejected', 'blocked']) {
    for (const embeddings of [false, true]) {
      const path = reviewPath(outcome, embeddings);
      assert.ok(!path.nodes.includes('registry'));
      assert.ok(!path.nodes.includes('sync'));
      assert.ok(!path.edges.includes('review-registry'));
      assert.ok(!path.edges.includes('review-embed'));
      assert.equal(path.edges.includes('review-parse'), outcome === 'rejected');
    }
  }
  assert.equal(reviewPath('blocked', false).status, 'BLOCKED');
});

test('approval routes through optional metadata embedding only when enabled', () => {
  for (const embeddings of [false, true]) {
    const path = reviewPath('approved', embeddings);
    assert.equal(path.status, 'APPROVED');
    assert.deepEqual(path.nodes.slice(-2), ['registry', 'sync']);
    assert.equal(path.nodes.includes('embed'), embeddings);
    assert.equal(path.edges.includes('review-registry'), !embeddings);
    assert.equal(path.edges.includes('review-embed'), embeddings);
    assert.equal(path.edges.includes('embed-registry'), embeddings);
    assert.ok(path.edges.includes('registry-sync'));
    assert.ok(!path.edges.includes('review-parse'));
  }
  assert.throws(() => reviewPath('unknown', false), RangeError);
});
