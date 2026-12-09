/**
 * Shared constants for AuditReady.
 *
 * Linking model (kept deliberately simple and explainable):
 *  - A Jira issue is a "control" of a Confluence policy page when ANY of:
 *      a) the page body links to it (Jira issue macro or /browse/KEY URL), or
 *      b) the issue carries the label `policy-<pageId>`.
 *  - AuditReady adds the `policy-<pageId>` label to body-linked issues so the
 *    link survives body edits and is cheap to query with JQL afterwards.
 *  - Stale controls get the label `auditready-stale`.
 *  - Re-review tasks created by AuditReady carry `auditready-review` and
 *    `for-control-<ISSUEKEY>` so they can be found and de-duplicated.
 */

export const STALE_LABEL = 'auditready-stale';
export const REVIEW_LABEL = 'auditready-review';
export const EVIDENCE_PACK_TITLE_PREFIX = 'Audit evidence pack — ';

/** Hidden storage-format marker placed in generated evidence pack child pages. */
export const evidencePackMarker = (parentPageId, policyVersion) =>
  `<!-- auditready-evidence-pack:parent=${parentPageId}:version=${policyVersion} -->`;

/** Label that binds a Jira issue to a Confluence page id. */
export const policyLabel = (pageId) => `policy-${pageId}`;

/** Label placed on a re-review task pointing back at its control issue. */
export const controlForLabel = (issueKey) => `for-control-${issueKey}`;

/** Forge Storage key helpers (per-page records). */
export const storageKeys = {
  baseline: (pageId) => `page:${pageId}:baseline`,
  links: (pageId) => `page:${pageId}:links`,
  reviews: (pageId) => `page:${pageId}:reviews`,
  reviewTasks: (pageId) => `page:${pageId}:reviewTasks`,
  packs: (pageId) => `page:${pageId}:packs`,
};
