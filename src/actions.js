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
  markControlsReviewed as recordControlsReviewed,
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
  const { page, isEvidencePack, packMeta, baseline, recentPacks, impact } = await collectPageData(pageId);
  if (isEvidencePack) {
    return {
      pageId,
      pageTitle: page.title,
      pageUrl: page.url,
      isEvidencePack: true,
      parentPolicyPageId: packMeta ? packMeta.parentPageId : null,
      parentPolicyTitle: packMeta ? packMeta.parentTitle : null,
      parentPolicyUrl: packMeta ? packMeta.parentUrl : null,
      message: 'This page is an AuditReady evidence pack snapshot, not a live policy document.',
    };
  }
  return {
    pageId,
    pageTitle: page.title,
    pageUrl: page.url,
    currentVersion: impact.currentVersion,
    baselineVersion: baseline ? baseline.version : null,
    verdict: impact.verdict,
    readinessPct: impact.readinessPct,
    maxVersionDrift: impact.maxVersionDrift,
    totalControls: impact.total,
    currentCount: impact.currentCount,
    staleCount: impact.staleCount,
    neverReviewedCount: impact.neverReviewedCount,
    latestEvidencePackUrl: recentPacks.length > 0 ? recentPacks[0].url : null,
    controls: impact.items.map((item) => ({
      key: item.key,
      summary: item.summary,
      status: item.status,
      assignee: item.assigneeName,
      state: item.state,
      reviewedVersion: item.reviewedVersion,
      reviewedBy: item.reviewedByName || item.reviewedBy || null,
      reason: item.reason,
      url: item.url,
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
    verdict: result.model.verdict,
    readinessPct: result.model.readinessPct,
    counts: result.model.counts,
  };
}

export async function markControlsReviewed(event) {
  const pageId = requirePageId(event);
  const inputs = readInputs(event);
  const actorAccountId =
    (event && event.context && (event.context.accountId || event.context.principalId)) || 'rovo-agent';
  const { page, impact, markedCount, markedKeys, closedTasks } = await recordControlsReviewed(pageId, {
    reviewedBy: actorAccountId,
    note: inputs.note || 'Attested via AuditReady Auditor (Rovo)',
  });
  return {
    pageId,
    pageTitle: page.title,
    markedCount,
    markedKeys,
    closedReviewTasks: closedTasks,
    currentVersion: page.version,
    verdict: impact.verdict,
    readinessPct: impact.readinessPct,
    remainingNeedsReview: impact.needsReviewCount,
  };
}
