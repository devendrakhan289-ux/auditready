import { test } from 'node:test';
import assert from 'node:assert/strict';

import { assessControl, computeImpact, planReviewTasks, reviewTaskLabels } from '../src/lib/impact.js';

const control = (key, extra = {}) => ({
  key,
  summary: `Control ${key}`,
  status: 'In Progress',
  statusCategory: 'indeterminate',
  assigneeName: 'Ada',
  assigneeAccountId: 'acc-1',
  ...extra,
});

test('control reviewed at current version is current', () => {
  const item = assessControl(control('A-1'), { reviewedVersion: 5 }, 3, 5);
  assert.equal(item.state, 'current');
  assert.equal(item.needsReview, false);
});

test('control reviewed at older version is stale', () => {
  const item = assessControl(control('A-1'), { reviewedVersion: 3 }, 3, 5);
  assert.equal(item.state, 'stale');
  assert.equal(item.needsReview, true);
});

test('control never reviewed and linked at older version is never-reviewed', () => {
  const item = assessControl(control('A-1'), undefined, 2, 5);
  assert.equal(item.state, 'never-reviewed');
  assert.equal(item.needsReview, true);
});

test('control linked at current version starts current without a review', () => {
  const item = assessControl(control('A-1'), undefined, 5, 5);
  assert.equal(item.state, 'current');
  assert.equal(item.needsReview, false);
});

test('control with no review and no link version needs review', () => {
  const item = assessControl(control('A-1'), undefined, undefined, 5);
  assert.equal(item.state, 'never-reviewed');
  assert.equal(item.needsReview, true);
});

test('computeImpact aggregates counts', () => {
  const impact = computeImpact({
    pageId: '99',
    currentVersion: 4,
    controls: [control('A-1'), control('A-2'), control('A-3')],
    reviews: { 'A-1': { reviewedVersion: 4 }, 'A-2': { reviewedVersion: 1 } },
    linkedVersions: { 'A-3': 2 },
  });
  assert.equal(impact.total, 3);
  assert.equal(impact.currentCount, 1);
  assert.equal(impact.staleCount, 1);
  assert.equal(impact.neverReviewedCount, 1);
  assert.equal(impact.needsReviewCount, 2);
});

test('planReviewTasks skips controls with an open review task', () => {
  const impact = computeImpact({
    pageId: '99',
    currentVersion: 4,
    controls: [control('A-1'), control('A-2')],
    reviews: { 'A-1': { reviewedVersion: 1 }, 'A-2': { reviewedVersion: 2 } },
    linkedVersions: {},
  });
  const plan = planReviewTasks(impact, ['A-1']);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].controlKey, 'A-2');
  assert.equal(plan[0].projectKey, 'A');
  assert.match(plan[0].summary, /Re-review A-2/);
  assert.match(plan[0].summary, /v4/);
  assert.deepEqual(plan[0].labels, ['auditready-review', 'for-control-A-2']);
});

test('planReviewTasks is empty when everything is current', () => {
  const impact = computeImpact({
    pageId: '99',
    currentVersion: 4,
    controls: [control('A-1')],
    reviews: { 'A-1': { reviewedVersion: 4 } },
    linkedVersions: {},
  });
  assert.deepEqual(planReviewTasks(impact, []), []);
});

test('reviewTaskLabels are stable', () => {
  assert.deepEqual(reviewTaskLabels('X-9'), ['auditready-review', 'for-control-X-9']);
});

test('computeImpact calculates readinessPct, verdict, and maxVersionDrift', () => {
  const empty = computeImpact({ pageId: '1', currentVersion: 1, controls: [] });
  assert.equal(empty.verdict, 'unmapped');
  assert.equal(empty.readinessPct, null);
  assert.equal(empty.maxVersionDrift, 0);

  const partial = computeImpact({
    pageId: '2',
    currentVersion: 4,
    controls: [control('A-1'), control('A-2')],
    reviews: {
      'A-1': { reviewedVersion: 4, reviewedBy: 'acc-1', reviewedByName: 'Ritian Liu', note: 'Verified' },
      'A-2': { reviewedVersion: 2 },
    },
    linkedVersions: {},
  });
  assert.equal(partial.verdict, 'action-required');
  assert.equal(partial.readinessPct, 50);
  assert.equal(partial.maxVersionDrift, 2);
  assert.equal(partial.items[0].reviewedByName, 'Ritian Liu');
  assert.equal(partial.items[0].reviewNote, 'Verified');

  const ready = computeImpact({
    pageId: '3',
    currentVersion: 4,
    controls: [control('A-1'), control('A-2')],
    reviews: { 'A-1': { reviewedVersion: 4 }, 'A-2': { reviewedVersion: 4 } },
    linkedVersions: {},
  });
  assert.equal(ready.verdict, 'ready');
  assert.equal(ready.readinessPct, 100);
  assert.equal(ready.maxVersionDrift, 0);
});
