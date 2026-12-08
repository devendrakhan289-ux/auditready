/**
 * Resolver for the Confluence content byline UI (src/frontend/index.jsx).
 * Functions are invoked from the frontend via @forge/bridge `invoke`.
 */

import ResolverPkg from '@forge/resolver';
import { collectPageData, runImpactCheck, generateEvidencePack, markAllReviewed } from './lib/orchestrate.js';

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

function toStatus(impact, page) {
  return {
    pageId: page.id,
    pageTitle: page.title,
    pageUrl: page.url,
    currentVersion: impact.currentVersion,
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
      reason: item.reason,
      url: item.url,
    })),
  };
}

/** Read-only status for the byline panel. */
resolver.define('getStatus', async (req) => {
  const pageId = pageIdFrom(req);
  const { page, impact } = await collectPageData(pageId);
  return toStatus(impact, page);
});

/** Full check: flag stale controls + open re-review tasks. */
resolver.define('runCheck', async (req) => {
  const pageId = pageIdFrom(req);
  const result = await runImpactCheck(pageId, { source: 'byline' });
  return {
    ...toStatus(result.impact, result.page),
    changed: result.changed,
    firstRun: result.firstRun,
    createdTasks: result.createdTasks,
    flagged: result.flagged,
  };
});

/** Create the evidence pack page and return its title/URL. */
resolver.define('generateEvidencePack', async (req) => {
  const pageId = pageIdFrom(req);
  const result = await generateEvidencePack(pageId, { generatedBy: 'byline' });
  return { title: result.title, url: result.url, counts: result.model.counts };
});

/** Mark every linked control reviewed at the current policy version. */
resolver.define('markReviewed', async (req) => {
  const pageId = pageIdFrom(req);
  const reviewedBy = req && req.context ? req.context.accountId || null : null;
  const result = await markAllReviewed(pageId, { reviewedBy });
  return { ...toStatus(result.impact, result.page), markedCount: result.markedCount };
});

export const handler = resolver.getDefinitions();
