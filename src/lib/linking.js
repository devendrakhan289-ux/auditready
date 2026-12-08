/**
 * Pure logic: discover which Jira issues are linked from a Confluence page.
 * No Forge imports — unit-testable with plain Node.
 */

import { policyLabel } from './constants.js';

const ISSUE_KEY_PATTERN = '[A-Z][A-Z0-9_]*-\\d+';
const browseUrlRe = new RegExp(`/browse/(${ISSUE_KEY_PATTERN})`, 'g');
const jiraMacroBlockRe = /<ac:structured-macro[^>]*ac:name="jira"[\s\S]*?<\/ac:structured-macro>/g;
const jiraMacroKeyRe = new RegExp(
  `<ac:parameter[^>]*ac:name="key"[^>]*>\\s*(${ISSUE_KEY_PATTERN})\\s*<\\/ac:parameter>`,
);

/**
 * Extract Jira issue keys referenced by a Confluence storage-format body:
 *  - Jira issue macros: <ac:structured-macro ac:name="jira">…key param…</…>
 *  - Plain links / text containing …/browse/PROJ-123
 * Returns a sorted, de-duplicated array of issue keys.
 */
export function extractIssueKeysFromStorageBody(body) {
  if (!body || typeof body !== 'string') return [];
  const keys = new Set();

  for (const match of body.matchAll(browseUrlRe)) {
    keys.add(match[1]);
  }
  for (const block of body.matchAll(jiraMacroBlockRe)) {
    const keyMatch = block[0].match(jiraMacroKeyRe);
    if (keyMatch) keys.add(keyMatch[1]);
  }
  return [...keys].sort();
}

/** Merge several key lists into one sorted, de-duplicated array. */
export function mergeIssueKeys(...lists) {
  const keys = new Set();
  for (const list of lists) {
    for (const key of list || []) keys.add(key);
  }
  return [...keys].sort();
}

/** Escape a value for safe inclusion inside a double-quoted JQL string. */
export function escapeJqlString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** JQL: all issues labelled as controls of the given page. */
export function buildFindControlsJql(pageId) {
  return `labels = "${escapeJqlString(policyLabel(pageId))}" ORDER BY key ASC`;
}

/** JQL: open AuditReady re-review tasks (optionally for one control). */
export function buildFindOpenReviewTasksJql(controlKey) {
  const base = 'labels = "auditready-review" AND statusCategory != Done';
  if (!controlKey) return `${base} ORDER BY created ASC`;
  return `${base} AND labels = "${escapeJqlString(`for-control-${controlKey}`)}" ORDER BY created ASC`;
}

/** JQL: fetch specific issues by key. */
export function buildIssuesByKeysJql(keys) {
  const list = keys.map((k) => `"${escapeJqlString(k)}"`).join(', ');
  return `key in (${list}) ORDER BY key ASC`;
}

/** Project key portion of an issue key (ABC-123 -> ABC). */
export function projectKeyOf(issueKey) {
  const idx = String(issueKey).lastIndexOf('-');
  return idx > 0 ? String(issueKey).slice(0, idx) : String(issueKey);
}
