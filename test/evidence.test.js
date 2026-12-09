import { test } from 'node:test';
import assert from 'node:assert/strict';

import { computeImpact } from '../src/lib/impact.js';
import { buildEvidenceModel, renderEvidenceStorageFormat, evidencePageTitle, escapeHtml } from '../src/lib/evidence.js';

function sampleModel(overrides = {}) {
  const impact = computeImpact({
    pageId: '4242',
    currentVersion: 3,
    controls: [
      { key: 'FIN-1', summary: 'Dual authorisation <check>', status: 'Done', statusCategory: 'done', assigneeName: 'Ada' },
      { key: 'FIN-2', summary: 'Quarterly access review', status: 'To Do', statusCategory: 'new', assigneeName: null },
    ],
    reviews: { 'FIN-1': { reviewedVersion: 1, reviewedAt: '2026-11-01T00:00:00Z', reviewedBy: 'Ada' } },
    linkedVersions: { 'FIN-2': 3 },
  });
  return buildEvidenceModel({
    page: { id: '4242', title: 'Payments Policy', url: 'https://x/wiki/pages/4242', spaceKey: 'FIN' },
    versions: [
      { number: 1, createdAt: '2026-10-01', authorName: 'Ada', message: 'Initial' },
      { number: 3, createdAt: '2026-12-01', authorName: 'Ben', message: 'Tighten limits' },
      { number: 2, createdAt: '2026-11-01', authorName: 'Ada', message: '' },
    ],
    impact,
    reviews: { 'FIN-1': { reviewedVersion: 1, reviewedAt: '2026-11-01T00:00:00Z', reviewedBy: 'Ada' } },
    openReviewTasks: [{ key: 'FIN-9', summary: '[AuditReady] Re-review FIN-1 — policy updated to v3' }],
    generatedAt: '2026-12-08T00:00:00Z',
    generatedBy: 'trigger',
    ...overrides,
  });
}
test('evidence model sorts the timeline newest-first and counts states', () => {
  const model = sampleModel();
  assert.deepEqual(model.timeline.map((v) => v.number), [3, 2, 1]);
  assert.equal(model.counts.total, 2);
  assert.equal(model.counts.stale, 1); // FIN-1 reviewed at v1, policy at v3
  assert.equal(model.counts.current, 1); // FIN-2 linked at v3
  assert.equal(model.counts.openReviewTasks, 1);
  assert.equal(model.approvalTrail.length, 1);
  assert.equal(model.approvalTrail[0].controlKey, 'FIN-1');
});

test('rendered pack contains timeline, control states and review tasks', () => {
  const html = renderEvidenceStorageFormat(sampleModel());
  assert.match(html, /Audit evidence pack/);
  assert.match(html, /Payments Policy/);
  assert.match(html, /Tighten limits/);
  assert.match(html, /FIN-1/);
  assert.match(html, /STALE/);
  assert.match(html, /FIN-9/);
  assert.match(html, /ac:name="status"/);
});

test('rendered pack escapes HTML in summaries and titles', () => {
  const html = renderEvidenceStorageFormat(sampleModel());
  assert.doesNotMatch(html, /Dual authorisation <check>/);
  assert.match(html, /Dual authorisation &lt;check&gt;/);
});

test('pack with no controls explains how to link controls', () => {
  const impact = computeImpact({ pageId: '7', currentVersion: 1, controls: [], reviews: {}, linkedVersions: {} });
  const model = buildEvidenceModel({
    page: { id: '7', title: 'Empty Policy' },
    versions: [],
    impact,
    reviews: {},
    openReviewTasks: [],
    generatedAt: '2026-12-08T00:00:00Z',
    generatedBy: 'byline',
  });
  const html = renderEvidenceStorageFormat(model);
  assert.match(html, /No linked controls found/);
  assert.match(html, /No version history available/);
  assert.match(html, /No reviews recorded yet/);
});

test('evidencePageTitle includes policy title and version', () => {
  const model = sampleModel();
  assert.equal(evidencePageTitle(model, '2026-12-08'), 'Audit evidence pack — Payments Policy — v3 — 2026-12-08');
});

test('escapeHtml escapes the five specials', () => {
  assert.equal(escapeHtml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;\'&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('rendered pack prefers human reviewedByName, includes links, and embeds pack marker', () => {
  const impact = computeImpact({
    pageId: '3375106',
    currentVersion: 3,
    controls: [
      {
        key: 'FIN-1',
        summary: 'Dual authorisation',
        status: 'Done',
        statusCategory: 'done',
        assigneeName: 'Ritian Liu',
        url: 'https://example.atlassian.net/browse/FIN-1',
      },
    ],
    reviews: {
      'FIN-1': {
        reviewedVersion: 3,
        reviewedAt: '2026-12-09T16:00:00Z',
        reviewedBy: '712020:defb5d78-4831-4ff1-a1b4-4a75e1b14549',
        reviewedByName: 'Ritian Liu',
        note: 'Threshold checked',
      },
    },
    linkedVersions: { 'FIN-1': 1 },
  });
  const model = buildEvidenceModel({
    page: { id: '3375106', title: 'Payments Policy v3', url: 'https://example.atlassian.net/wiki/pages/3375106' },
    versions: [{ number: 3, createdAt: '2026-12-09T15:00:00Z', authorId: '712020:abc', authorName: 'Ritian Liu', message: 'v3' }],
    impact,
    reviews: {
      'FIN-1': {
        reviewedVersion: 3,
        reviewedAt: '2026-12-09T16:00:00Z',
        reviewedBy: '712020:defb5d78-4831-4ff1-a1b4-4a75e1b14549',
        reviewedByName: 'Ritian Liu',
        note: 'Threshold checked',
      },
    },
    openReviewTasks: [],
    generatedAt: '2026-12-09T16:05:00Z',
    generatedBy: 'Ritian Liu (via AuditReady byline)',
  });
  const html = renderEvidenceStorageFormat(model);
  assert.match(html, /<!-- auditready-evidence-pack:parent=3375106:version=3 -->/);
  assert.match(html, /AUDIT READY/);
  assert.match(html, /Ritian Liu/);
  assert.doesNotMatch(html, /712020:defb5d78/);
  assert.match(html, /href="https:\/\/example\.atlassian\.net\/browse\/FIN-1"/);
  assert.match(html, /Threshold checked/);
});
