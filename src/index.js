/**
 * Resolver for the Confluence content byline UI (src/frontend/index.jsx).
 * Functions are invoked from the frontend via @forge/bridge `invoke`.
 */

import ResolverPkg from '@forge/resolver';
import {
  collectPageData,
  runImpactCheck,
  generateEvidencePack,
  markControlsReviewed,
  linkControlToPolicy,
} from './lib/orchestrate.js';

const Resolver = ResolverPkg.default || ResolverPkg;
const resolver = new Resolver();

function pageIdFrom(req) {
  const fromPayload = req && req.payload && req.payload.pageId;
  const fromContext =
    req && req.context && req.context.extension && req.context.extension.content
      ? req.context.extension.content.id
      : null;
  const pageId = fromPayload || fromContext;
  if (!pageId) throw new Error('AuditReady: no pageId in payload or extension context.');
  return String(pageId);
}

function accountIdFrom(req) {
  return req && req.context ? req.context.accountId || null : null;
}

function toStatus(data) {
  const { page, impact, isEvidencePack = false, packMeta = null, baseline = null, recentPacks = [] } = data;
  return {
    pageId: page.id,
    pageTitle: page.title,
    pageUrl: page.url,
    isEvidencePack,
    packMeta,
    baselineVersion: baseline ? baseline.version : null,
    baselineCheckedAt: baseline ? baseline.checkedAt : null,
    recentPacks,
    currentVersion: impact.currentVersion,
    verdict: impact.verdict,
    readinessPct: impact.readinessPct,
    maxVersionDrift: impact.maxVersionDrift,
    total: impact.total,
    currentCount: impact.currentCount,
    staleCount: impact.staleCount,
    neverReviewedCount: impact.neverReviewedCount,
    needsReviewCount: impact.needsReviewCount,
    items: impact.items.map((item) => ({
      key: item.key,
      summary: item.summary,
      status: item.status,
      assigneeName: item.assigneeName,
      state: item.state,
      needsReview: item.needsReview,
      reviewedVersion: item.reviewedVersion,
      reviewedByName: item.reviewedByName || item.reviewedBy || null,
      reviewedAt: item.reviewedAt || null,
      reviewNote: item.reviewNote || null,
      reason: item.reason,
      url: item.url,
    })),
  };
}

/** Read-only status for the byline panel. */
resolver.define('getStatus', async (req) => {
  const pageId = pageIdFrom(req);
  const data = await collectPageData(pageId);
  return toStatus(data);
});

/** Full check: flag stale controls + open re-review tasks. */
resolver.define('runCheck', async (req) => {
  const pageId = pageIdFrom(req);
  const result = await runImpactCheck(pageId, { source: 'byline' });
  return {
    ...toStatus(result),
    changed: result.changed,
    firstRun: result.firstRun,
    createdTasks: result.createdTasks,
    flagged: result.flagged,
  };
});

/** Link an existing Jira control issue to this policy without bumping policy version. */
resolver.define('linkControl', async (req) => {
  const pageId = pageIdFrom(req);
  const issueKey = req && req.payload ? req.payload.issueKey : '';
  const result = await linkControlToPolicy(pageId, issueKey, {
    actorAccountId: accountIdFrom(req),
  });
  return {
    ...toStatus(result),
    linkedKey: result.linkedKey,
    alreadyLinked: result.alreadyLinked,
  };
});

/** Create the evidence pack page and return its title/URL. */
resolver.define('generateEvidencePack', async (req) => {
  const pageId = pageIdFrom(req);
  const result = await generateEvidencePack(pageId, {
    generatedBy: 'byline',
    actorAccountId: accountIdFrom(req),
  });
  return {
    title: result.title,
    url: result.url,
    counts: result.model.counts,
    verdict: result.model.verdict,
    readinessPct: result.model.readinessPct,
    recentPacks: result.recentPacks,
  };
});

/** Mark one, several, or all linked controls reviewed at the current policy version. */
resolver.define('markReviewed', async (req) => {
  const pageId = pageIdFrom(req);
  const payload = (req && req.payload) || {};
  const issueKeys = Array.isArray(payload.issueKeys)
    ? payload.issueKeys
    : payload.issueKey
      ? [payload.issueKey]
      : null;
  const note = payload.note || null;
  const result = await markControlsReviewed(pageId, {
    issueKeys,
    reviewedBy: accountIdFrom(req),
    note,
  });
  return {
    ...toStatus(result),
    markedCount: result.markedCount,
    markedKeys: result.markedKeys,
    closedTasks: result.closedTasks,
  };
});

export const handler = resolver.getDefinitions();
