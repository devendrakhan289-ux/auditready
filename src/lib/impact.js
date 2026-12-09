/**
 * Pure logic: change-impact assessment and re-review task planning.
 * No Forge imports — unit-testable with plain Node.
 *
 * Review model: AuditReady keeps its own review ledger per policy page.
 * A control's "effective reviewed version" is:
 *   - the version recorded in the ledger when a human marked it reviewed, or
 *   - if never marked, the policy version at which the control was linked
 *     (a control linked against the current text starts out current).
 * A control needs re-review when effective reviewed version < current
 * policy version. State is:
 *   - 'current'        — reviewed (or linked) at the current version
 *   - 'stale'          — reviewed before, but the policy moved on
 *   - 'never-reviewed' — no ledger entry and linked at an older version
 */

import { REVIEW_LABEL, controlForLabel } from './constants.js';
import { projectKeyOf } from './linking.js';

/**
 * Assess one control issue.
 * @param {object} control  {key, summary, status, statusCategory, assigneeName, assigneeAccountId}
 * @param {object|undefined} review  ledger entry {reviewedVersion, reviewedAt, reviewedBy}
 * @param {number|undefined} linkedVersion  policy version when the control was linked
 * @param {number} currentVersion  current policy page version
 */
export function assessControl(control, review, linkedVersion, currentVersion) {
  const reviewedVersion =
    review && typeof review.reviewedVersion === 'number' ? review.reviewedVersion : null;
  const baselineVersion =
    reviewedVersion !== null
      ? reviewedVersion
      : typeof linkedVersion === 'number'
        ? linkedVersion
        : 0;
  const needsReview = baselineVersion < currentVersion;

  let state;
  let reason;
  if (!needsReview) {
    state = 'current';
    reason =
      reviewedVersion !== null
        ? `Reviewed against policy v${reviewedVersion} (current).`
        : `Linked at policy v${baselineVersion} (current).`;
  } else if (reviewedVersion === null) {
    state = 'never-reviewed';
    reason = `Never reviewed; linked at policy v${baselineVersion}, policy is now v${currentVersion}.`;
  } else {
    state = 'stale';
    reason = `Reviewed against policy v${reviewedVersion}, policy is now v${currentVersion}.`;
  }

  return {
    ...control,
    state,
    needsReview,
    reviewedVersion,
    reviewedAt: (review && review.reviewedAt) || null,
    reviewedBy: (review && review.reviewedBy) || null,
    reviewedByName: (review && review.reviewedByName) || null,
    reviewNote: (review && review.note) || null,
    baselineVersion,
    reason,
  };
}

/**
 * Assess all controls of a page.
 * @param {object} args
 * @param {string} args.pageId
 * @param {number} args.currentVersion
 * @param {Array}  args.controls        normalized Jira issues
 * @param {object} args.reviews         map issueKey -> ledger entry
 * @param {object} args.linkedVersions  map issueKey -> policy version at link time
 */
export function computeImpact({ pageId, currentVersion, controls, reviews = {}, linkedVersions = {} }) {
  const items = (controls || []).map((control) =>
    assessControl(control, reviews[control.key], linkedVersions[control.key], currentVersion),
  );
  const total = items.length;
  const currentCount = items.filter((i) => i.state === 'current').length;
  const staleCount = items.filter((i) => i.state === 'stale').length;
  const neverReviewedCount = items.filter((i) => i.state === 'never-reviewed').length;
  const needsReviewCount = items.filter((i) => i.needsReview).length;
  const readinessPct = total === 0 ? null : Math.round((currentCount / total) * 100);
  const verdict = total === 0 ? 'unmapped' : needsReviewCount === 0 ? 'ready' : 'action-required';
  const earliestBaseline =
    total === 0 ? null : Math.min(...items.map((i) => i.baselineVersion));
  const maxVersionDrift =
    earliestBaseline === null ? 0 : Math.max(0, currentVersion - earliestBaseline);

  return {
    pageId,
    currentVersion,
    total,
    currentCount,
    staleCount,
    neverReviewedCount,
    needsReviewCount,
    readinessPct,
    verdict,
    maxVersionDrift,
    items,
  };
}

/** Summary line for a re-review task for one control. */
export function reviewTaskSummary(controlKey, currentVersion) {
  return `[AuditReady] Re-review ${controlKey} — policy updated to v${currentVersion}`;
}

/** Labels for a re-review task. */
export function reviewTaskLabels(controlKey) {
  return [REVIEW_LABEL, controlForLabel(controlKey)];
}

/**
 * Plan re-review tasks: one per control that needs review and does not
 * already have an open review task.
 * @param {object} impact  result of computeImpact()
 * @param {Iterable<string>} openReviewControlKeys  control keys with an open review task
 * @returns {Array<{controlKey, projectKey, summary, labels}>}
 */
export function planReviewTasks(impact, openReviewControlKeys) {
  const open = new Set(openReviewControlKeys || []);
  return impact.items
    .filter((item) => item.needsReview && !open.has(item.key))
    .map((item) => ({
      controlKey: item.key,
      projectKey: projectKeyOf(item.key),
      summary: reviewTaskSummary(item.key, impact.currentVersion),
      labels: reviewTaskLabels(item.key),
    }));
}
