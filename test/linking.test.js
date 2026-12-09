import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  extractIssueKeysFromStorageBody,
  mergeIssueKeys,
  normalizeIssueKeyInput,
  parseEvidencePackMeta,
  filterTasksForControls,
  buildFindControlsJql,
  buildFindOpenReviewTasksJql,
  buildIssuesByKeysJql,
  projectKeyOf,
  escapeJqlString,
} from '../src/lib/linking.js';

test('extracts keys from /browse/ links and plain URLs', () => {
  const body = `
    <p>See <a href="https://example.atlassian.net/browse/COMP-12">COMP-12</a> and
    https://example.atlassian.net/browse/OPS-3 for details.</p>`;
  assert.deepEqual(extractIssueKeysFromStorageBody(body), ['COMP-12', 'OPS-3']);
});

test('extracts keys from Jira issue macros in storage format', () => {
  const body = `
    <ac:structured-macro ac:name="jira" ac:schema-version="1" ac:macro-id="x">
      <ac:parameter ac:name="server">Jira</ac:parameter>
      <ac:parameter ac:name="key">FIN-101</ac:parameter>
    </ac:structured-macro>`;
  assert.deepEqual(extractIssueKeysFromStorageBody(body), ['FIN-101']);
});

test('de-duplicates and sorts keys across both sources', () => {
  const body = `
    <p><a href="https://x.atlassian.net/browse/ZZ-9">ZZ-9</a></p>
    <ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">AA-1</ac:parameter></ac:structured-macro>
    <p>again ZZ-9 and AA-1</p>`;
  // AA-1 only appears via macro (no /browse/ link); ZZ-9 via browse link.
  assert.deepEqual(extractIssueKeysFromStorageBody(body), ['AA-1', 'ZZ-9']);
});

test('ignores non-jira macros and empty bodies', () => {
  const body = `<ac:structured-macro ac:name="toc"><ac:parameter ac:name="key">NOPE-1</ac:parameter></ac:structured-macro>`;
  assert.deepEqual(extractIssueKeysFromStorageBody(body), []);
  assert.deepEqual(extractIssueKeysFromStorageBody(''), []);
  assert.deepEqual(extractIssueKeysFromStorageBody(null), []);
  assert.deepEqual(extractIssueKeysFromStorageBody(undefined), []);
});

test('mergeIssueKeys merges and de-duplicates', () => {
  assert.deepEqual(mergeIssueKeys(['B-2', 'A-1'], ['A-1', 'C-3'], []), ['A-1', 'B-2', 'C-3']);
  assert.deepEqual(mergeIssueKeys(), []);
  assert.deepEqual(mergeIssueKeys(null, undefined), []);
});

test('JQL builders produce expected strings', () => {
  assert.equal(buildFindControlsJql('12345'), 'labels = "policy-12345" ORDER BY key ASC');
  assert.equal(
    buildFindOpenReviewTasksJql(),
    'labels = "auditready-review" AND statusCategory != Done ORDER BY created ASC',
  );
  assert.equal(
    buildFindOpenReviewTasksJql('COMP-12'),
    'labels = "auditready-review" AND statusCategory != Done AND labels = "for-control-COMP-12" ORDER BY created ASC',
  );
  assert.equal(buildIssuesByKeysJql(['A-1', 'B-2']), 'key in ("A-1", "B-2") ORDER BY key ASC');
});

test('escapeJqlString escapes quotes and backslashes', () => {
  assert.equal(escapeJqlString('a"b\\c'), 'a\\"b\\\\c');
});

test('projectKeyOf splits issue keys', () => {
  assert.equal(projectKeyOf('COMP-12'), 'COMP');
  assert.equal(projectKeyOf('ABC_DEF-7'), 'ABC_DEF');
});

test('extracts keys from modern Jira /issues/ and Kanban ?selectedIssue= links', () => {
  const body = `
    <p><a href="https://site.atlassian.net/jira/software/projects/FIN/boards/179?selectedIssue=FIN-2">Board card</a></p>
    <p><a href="https://site.atlassian.net/jira/core/projects/FIN/issues/FIN-7?filter=all&amp;selectedIssue=FIN-8">List</a></p>`;
  assert.deepEqual(extractIssueKeysFromStorageBody(body), ['FIN-2', 'FIN-7', 'FIN-8']);
});

test('normalizeIssueKeyInput normalizes case and rejects invalid keys', () => {
  assert.equal(normalizeIssueKeyInput('  fin-12 '), 'FIN-12');
  assert.equal(normalizeIssueKeyInput('OPS_2-99'), 'OPS_2-99');
  assert.equal(normalizeIssueKeyInput('not-a-key-'), null);
  assert.equal(normalizeIssueKeyInput('123-45'), null);
  assert.equal(normalizeIssueKeyInput(''), null);
});

test('parseEvidencePackMeta detects embedded marker and prevents recursive key extraction', () => {
  const packBody = `<!-- auditready-evidence-pack:parent=3375106:version=3 --><p><a href="https://x/browse/FIN-1">FIN-1</a></p>`;
  assert.deepEqual(parseEvidencePackMeta({ title: 'Anything', body: packBody }), {
    isEvidencePack: true,
    parentPageId: '3375106',
    policyVersion: 3,
  });
  assert.deepEqual(extractIssueKeysFromStorageBody(packBody), []);
  assert.equal(
    parseEvidencePackMeta({ title: 'Audit evidence pack — Payments Policy — v3 — 2026-12-09', body: '<p>hi</p>' })
      .isEvidencePack,
    true,
  );
  assert.equal(parseEvidencePackMeta({ title: 'Payments Policy v3', body: '<p>hi</p>' }).isEvidencePack, false);
});

test('filterTasksForControls scopes open re-review tasks strictly to current page controls', () => {
  const tasks = [
    { key: 'FIN-4', labels: ['auditready-review', 'for-control-FIN-1'] },
    { key: 'FIN-5', labels: ['auditready-review', 'for-control-FIN-2'] },
    { key: 'SEC-9', labels: ['auditready-review', 'for-control-SEC-1'] },
  ];
  const { matchingTasks, openControlKeys } = filterTasksForControls(tasks, ['FIN-1', 'FIN-3']);
  assert.deepEqual(
    matchingTasks.map((t) => t.key),
    ['FIN-4'],
  );
  assert.deepEqual([...openControlKeys], ['FIN-1']);
  assert.deepEqual(filterTasksForControls(tasks, []).matchingTasks, []);
});
