/**
 * Orchestration: the AuditReady pipeline shared by the page trigger, the
 * byline resolver and the Rovo actions.
 *
 *   collectPageData(pageId)   — read-only: page + controls + impact
 *   runImpactCheck(pageId)    — full: flag stale controls, open review tasks
 *   generateEvidencePack(...) — build + create the evidence pack page
 *   markAllReviewed(...)      — record reviews at the current version
 */

import {
  getSiteBaseUrl,
  getPage,
  listPageVersions,
  searchIssues,
  createIssue,
  createPage,
  addComment,
  updateLabels,
  issueBrowseUrl,
} from './api.js';
import * as ledger from './ledger.js';
import { STALE_LABEL, policyLabel } from './constants.js';
import {
  extractIssueKeysFromStorageBody,
  mergeIssueKeys,
  buildFindControlsJql,
  buildFindOpenReviewTasksJql,
  buildIssuesByKeysJql,
} from './linking.js';
import { computeImpact, planReviewTasks } from './impact.js';
import { buildEvidenceModel, renderEvidenceStorageFormat, evidencePageTitle } from './evidence.js';
import { doc, paragraph, richParagraph } from './adf.js';

/**
 * Read-only collection: fetch the page, discover its controls (body links +
 * policy label + previously stored links), and compute the impact.
 * Returns {page, controls, reviews, linkedVersions, impact}.
 */
export async function collectPageData(pageId) {
  const baseUrl = await getSiteBaseUrl();
  const page = await getPage(pageId, baseUrl);
  const stored = await ledger.getLinks(pageId);

  const bodyKeys = extractIssueKeysFromStorageBody(page.body);
  const labelled = await searchIssues(buildFindControlsJql(pageId), baseUrl);
  const allKeys = mergeIssueKeys(bodyKeys, labelled.map((i) => i.key), stored.issueKeys);

  // Labelled search already returned full issues; fetch any remaining keys.
  const byKey = new Map(labelled.map((issue) => [issue.key, issue]));
  const missing = allKeys.filter((key) => !byKey.has(key));
  if (missing.length > 0) {
    const fetched = await searchIssues(buildIssuesByKeysJql(missing), baseUrl);
    for (const issue of fetched) byKey.set(issue.key, issue);
  }
  const controls = allKeys.filter((key) => byKey.has(key)).map((key) => byKey.get(key));

  // Remember when each control was first linked (at the then-current version).
  const linkedVersions = { ...stored.linkedVersions };
  let linksChanged = false;
  for (const key of allKeys) {
    if (!(key in linkedVersions)) {
      linkedVersions[key] = page.version;
      linksChanged = true;
    }
  }
  if (linksChanged || stored.issueKeys.join() !== allKeys.join()) {
    await ledger.setLinks(pageId, { issueKeys: allKeys, linkedVersions });
  }

  const reviews = await ledger.getReviews(pageId);
  const impact = computeImpact({
    pageId,
    currentVersion: page.version,
    controls,
    reviews,
    linkedVersions,
  });

  return { page, baseUrl, controls, reviews, linkedVersions, impact };
}

/** Find control keys that already have an open AuditReady review task. */
async function findOpenReviewControlKeys(baseUrl) {
  const tasks = await searchIssues(buildFindOpenReviewTasksJql(), baseUrl);
  const controlKeys = new Set();
  for (const task of tasks) {
    for (const label of task.labels || []) {
      if (label.startsWith('for-control-')) controlKeys.add(label.slice('for-control-'.length));
    }
  }
  return { tasks, controlKeys };
}

/**
 * Full impact check (used by the trigger and the byline "Run check" button):
 * flag stale controls (label + comment) and open de-duplicated re-review
 * tasks assigned to each control's assignee. Updates the stored baseline.
 */
export async function runImpactCheck(pageId, { source = 'trigger' } = {}) {
  const { page, baseUrl, impact } = await collectPageData(pageId);
  const baseline = await ledger.getBaseline(pageId);

  // First sight of this page: establish the baseline, nothing to flag yet.
  if (!baseline) {
    await ledger.setBaseline(pageId, page.version);
    return { page, impact, changed: false, firstRun: true, createdTasks: [], flagged: [] };
  }
  if (page.version <= baseline.version) {
    return { page, impact, changed: false, firstRun: false, createdTasks: [], flagged: [] };
  }

  const { controlKeys: openFor } = await findOpenReviewControlKeys(baseUrl);
  const plan = planReviewTasks(impact, openFor);

  const createdTasks = [];
  for (const task of plan) {
    const control = impact.items.find((i) => i.key === task.controlKey);
    const description = doc(
      richParagraph([
        { text: 'AuditReady opened this re-review task because the policy page ' },
        { text: page.title, url: page.url || undefined },
        { text: ` was updated to v${page.version}.` },
      ]),
      richParagraph([
        { text: 'Control under review: ' },
        { text: task.controlKey, url: issueBrowseUrl(baseUrl, task.controlKey) },
        { text: ` — ${control ? control.reason : ''}` },
      ]),
      paragraph(
        'Please re-review the control against the current policy text, then use ' +
          '"Mark controls reviewed" in the AuditReady byline on the policy page.',
      ),
    );
    const taskKey = await createIssue({
      projectKey: task.projectKey,
      summary: task.summary,
      descriptionAdf: description,
      labels: task.labels,
      assigneeAccountId: control ? control.assigneeAccountId : null,
    });
    await ledger.recordReviewTask(pageId, task.controlKey, taskKey);
    createdTasks.push({ controlKey: task.controlKey, taskKey });
  }

  // Flag every control that needs review: stale label + explanatory comment.
  const flagged = [];
  for (const item of impact.items.filter((i) => i.needsReview)) {
    await updateLabels(item.key, { add: [STALE_LABEL, policyLabel(pageId)] });
    await addComment(
      item.key,
      doc(
        paragraph(
          `AuditReady (${source}): the linked policy "${page.title}" is now at v${page.version}. ` +
            `${item.reason} This control is flagged "${STALE_LABEL}" until it is re-reviewed ` +
            'and marked reviewed from the policy page.',
        ),
      ),
    );
    flagged.push(item.key);
  }

  await ledger.setBaseline(pageId, page.version);
  return { page, impact, changed: true, firstRun: false, createdTasks, flagged };
}

/**
 * Generate (or regenerate) the audit evidence pack page for a policy page.
 * The pack is created as a child of the policy page so it lives next to the
 * policy it evidences. Returns {title, url, model}.
 */
export async function generateEvidencePack(pageId, { generatedBy = 'AuditReady' } = {}) {
  const { page, baseUrl, impact, reviews } = await collectPageData(pageId);
  const versions = await listPageVersions(pageId);
  const { tasks } = await findOpenReviewControlKeys(baseUrl);
  const openReviewTasks = tasks.map((t) => ({ key: t.key, summary: t.summary, url: t.url }));

  const model = buildEvidenceModel({
    page,
    versions,
    impact,
    reviews,
    openReviewTasks,
    generatedAt: new Date().toISOString(),
    generatedBy,
  });

  const dateStr = new Date().toISOString().slice(0, 10);
  const title = evidencePageTitle(model, dateStr);
  const created = await createPage({
    spaceId: page.spaceId,
    parentId: page.id,
    title,
    storageValue: renderEvidenceStorageFormat(model),
  });

  let url = null;
  if (created._links && created._links.webui) {
    url = created._links.webui.startsWith('http')
      ? created._links.webui
      : `${baseUrl}/wiki${created._links.webui}`;
  }
  return { title, url, pageId: created.id, model };
}

/**
 * Record that all controls of a page were re-reviewed at the current policy
 * version; clears stale labels. Returns the updated impact.
 */
export async function markAllReviewed(pageId, { reviewedBy = null } = {}) {
  const { page, impact } = await collectPageData(pageId);
  const keys = impact.items.map((i) => i.key);
  await ledger.recordReviews(pageId, keys, page.version, reviewedBy);
  for (const item of impact.items.filter((i) => i.needsReview)) {
    await updateLabels(item.key, { remove: [STALE_LABEL] });
  }
  const refreshed = await collectPageData(pageId);
  return { page, impact: refreshed.impact, markedCount: keys.length };
}
