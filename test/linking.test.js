import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  extractIssueKeysFromStorageBody,
  mergeIssueKeys,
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
