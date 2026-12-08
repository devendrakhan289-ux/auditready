/**
 * Rovo agent action handlers (see manifest.yml `action` modules).
 *
 * Action functions receive their declared inputs on the event payload. The
 * exact envelope has varied across Forge versions, so inputs are read
 * defensively (event.payload / event.inputs / event itself). Return values
 * must be JSON-serializable — the agent narrates them back to the user.
 *
 * TODO(deploy): during the first `forge tunnel` session with Rovo, log one
 * raw event here and confirm the envelope, then trim the fallbacks.
 */

import {
  collectPageData,
  generateEvidencePack as buildEvidencePack,
  markAllReviewed,
} from './lib/orchestrate.js';

function readInputs(event) {
  if (!event || typeof event !== 'object') return {};
  return event.payload || event.inputs || event;
}

function requirePageId(event) {
  const { pageId } = readInputs(event);
  if (!pageId) throw new Error('Missing required input: pageId');
  return String(pageId);
}

export async function getChangeImpact(event) {
  const pageId = requirePageId(event);
  const { page, impact } = await collectPageData(pageId);
  return {
    pageId,
    pageTitle: page.title,
    pageUrl: page.url,
    currentVersion: impact.currentVersion,
    totalControls: impact.total,
    currentCount: impact.currentCount,
    staleCount: impact.staleCount,
    neverReviewedCount: impact.neverReviewedCount,
    controls: impact.items.map((item) => ({
      key: item.key,
      summary: item.summary,
      status: item.status,
      assignee: item.assigneeName,
      state: item.state,
      reviewedVersion: item.reviewedVersion,
      reason: item.reason,
    })),
  };
}

export async function generateEvidencePack(event) {
  const pageId = requirePageId(event);
  const result = await buildEvidencePack(pageId, { generatedBy: 'rovo-agent' });
  return {
    pageId,
    evidencePageTitle: result.title,
    evidencePageUrl: result.url,
    currentVersion: result.model.currentVersion,
    counts: result.model.counts,
  };
}

export async function markControlsReviewed(event) {
  const pageId = requirePageId(event);
  const { page, impact, markedCount } = await markAllReviewed(pageId, { reviewedBy: 'rovo-agent' });
  return {
    pageId,
    pageTitle: page.title,
    markedCount,
    currentVersion: page.version,
    remainingNeedsReview: impact.needsReviewCount,
  };
}
