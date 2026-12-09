/**
 * Pure logic: discover which Jira issues are linked from a Confluence page.
 * No Forge imports — unit-testable with plain Node.
 */

import { EVIDENCE_PACK_TITLE_PREFIX, controlForLabel, policyLabel } from './constants.js';

const ISSUE_KEY_PATTERN = '[A-Z][A-Z0-9_]*-\\d+';
const exactIssueKeyRe = new RegExp(`^${ISSUE_KEY_PATTERN}$`);
const browseUrlRe = new RegExp(`/(?:browse|issues)/(${ISSUE_KEY_PATTERN})`, 'g');
const selectedIssueParamRe = new RegExp(`(?:[?&]|&amp;)selectedIssue=(${ISSUE_KEY_PATTERN})`, 'g');
const jiraMacroBlockRe = /<ac:structured-macro[^>]*ac:name="jira"[\s\S]*?<\/ac:structured-macro>/g;
const jiraMacroKeyRe = new RegExp(
  `<ac:parameter[^>]*ac:name="key"[^>]*>\\s*(${ISSUE_KEY_PATTERN})\\s*<\\/ac:parameter>`,
);
const evidencePackMarkerRe =
  /<!--\s*auditready-evidence-pack(?::parent=([^\s:>]+))?(?::version=(\d+))?\s*-->/;

/** Normalize and validate a user-entered Jira issue key (e.g. "fin-1" -> "FIN-1"). */
export function normalizeIssueKeyInput(raw) {
  const cleaned = String(raw ?? '').trim().toUpperCase();
  return exactIssueKeyRe.test(cleaned) ? cleaned : null;
}

/**
 * Detect whether a Confluence page is an AuditReady-generated evidence pack
 * snapshot (by embedded storage marker or canonical title prefix) so triggers
 * and byline checks never mistake an evidence snapshot for a policy document.
 */
export function parseEvidencePackMeta({ title = '', body = '' } = {}) {
  const markerMatch = typeof body === 'string' ? body.match(evidencePackMarkerRe) : null;
  if (markerMatch) {
    return {
      isEvidencePack: true,
      parentPageId: markerMatch[1] || null,
      policyVersion: markerMatch[2] ? Number(markerMatch[2]) : null,
    };
  }
  if (typeof title === 'string' && title.startsWith(EVIDENCE_PACK_TITLE_PREFIX)) {
    return { isEvidencePack: true, parentPageId: null, policyVersion: null };
  }
  return { isEvidencePack: false, parentPageId: null, policyVersion: null };
}

/**
 * Extract Jira issue keys referenced by a Confluence storage-format body:
 *  - Jira issue macros: <ac:structured-macro ac:name="jira">…key param…</…>
 *  - Plain links / URLs containing …/browse/PROJ-123 or …/issues/PROJ-123
 *  - Board / backlog modal URLs containing ?selectedIssue=PROJ-123
 * Returns a sorted, de-duplicated array of issue keys.
 */
export function extractIssueKeysFromStorageBody(body) {
  if (!body || typeof body !== 'string') return [];
  if (parseEvidencePackMeta({ body }).isEvidencePack) return [];
  const keys = new Set();

  for (const match of body.matchAll(browseUrlRe)) {
    keys.add(match[1]);
  }
  for (const match of body.matchAll(selectedIssueParamRe)) {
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

/**
 * Scope open AuditReady re-review tasks to a specific set of control keys on
 * the current policy page so unrelated policies' tasks never leak across pages.
 */
export function filterTasksForControls(tasks, controlKeys) {
  const allowed = new Set(controlKeys || []);
  const matchingTasks = [];
  const openControlKeys = new Set();
  const prefix = controlForLabel('');

  for (const task of tasks || []) {
    let matchedForPage = false;
    for (const label of task.labels || []) {
      if (label.startsWith(prefix)) {
        const key = label.slice(prefix.length);
        if (allowed.size === 0 ? false : allowed.has(key)) {
          openControlKeys.add(key);
          matchedForPage = true;
        }
      }
    }
    if (matchedForPage) matchingTasks.push(task);
  }
  return { matchingTasks, openControlKeys };
}
