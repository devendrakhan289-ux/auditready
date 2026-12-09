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
  transitionIssueToDone,
  lookupUserName,
  issueBrowseUrl,
} from './api.js';
import * as ledger from './ledger.js';
import { STALE_LABEL, policyLabel } from './constants.js';
import {
  extractIssueKeysFromStorageBody,
  mergeIssueKeys,
  normalizeIssueKeyInput,
  parseEvidencePackMeta,
  filterTasksForControls,
  buildFindControlsJql,
  buildFindOpenReviewTasksJql,
  buildIssuesByKeysJql,
} from './linking.js';
import { computeImpact, planReviewTasks } from './impact.js';
import { buildEvidenceModel, renderEvidenceStorageFormat, evidencePageTitle } from './evidence.js';
import { doc, paragraph, richParagraph } from './adf.js';

/**
 * Resolve missing human display names on stored review ledger entries (e.g.
 * legacy entries that recorded only an Atlassian accountId) and persist back.
 */
async function enrichReviewerNames(pageId, reviews) {
  const enriched = { ...reviews };
  let mutated = false;
  const entries = Object.entries(enriched);
  await Promise.all(
    entries.map(async ([key, entry]) => {
      if (entry && entry.reviewedBy && !entry.reviewedByName) {
        const displayName = await lookupUserName(entry.reviewedBy, pageId);
        if (displayName) {
          enriched[key] = { ...entry, reviewedByName: displayName };
          mutated = true;
        }
      }
    }),
  );
  if (mutated) {
    await ledger.setReviews(pageId, enriched);
  }
  return enriched;
}

/**
 * Read-only collection: fetch the page, detect if it is an evidence pack
 * snapshot, discover linked controls (body links + policy label + stored
 * links), and compute deterministic impact.
 */
export async function collectPageData(pageId) {
  const baseUrl = await getSiteBaseUrl();
  const page = await getPage(pageId, baseUrl);
  const packMeta = parseEvidencePackMeta(page);

  if (packMeta.isEvidencePack) {
    let parentTitle = null;
    let parentUrl = null;
    if (packMeta.parentPageId) {
      const parentPage = await getPage(packMeta.parentPageId, baseUrl).catch(() => null);
      if (parentPage) {
        parentTitle = parentPage.title;
        parentUrl = parentPage.url;
      }
    }
    const emptyImpact = computeImpact({
      pageId,
      currentVersion: page.version,
      controls: [],
      reviews: {},
      linkedVersions: {},
    });
    return {
      page,
      baseUrl,
      isEvidencePack: true,
      packMeta: { ...packMeta, parentTitle, parentUrl },
      baseline: null,
      recentPacks: [],
      controls: [],
      reviews: {},
      linkedVersions: {},
      impact: emptyImpact,
    };
  }

  const [stored, baseline, recentPacks] = await Promise.all([
    ledger.getLinks(pageId),
    ledger.getBaseline(pageId),
    ledger.getEvidencePacks(pageId),
  ]);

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

  const rawReviews = await ledger.getReviews(pageId);
  const reviews = await enrichReviewerNames(pageId, rawReviews);
  const impact = computeImpact({
    pageId,
    currentVersion: page.version,
    controls,
    reviews,
    linkedVersions,
  });

  return {
    page,
    baseUrl,
    isEvidencePack: false,
    packMeta: null,
    baseline,
    recentPacks,
    controls,
    reviews,
    linkedVersions,
    impact,
  };
}

/**
 * Find open AuditReady re-review tasks scoped strictly to a set of control
 * keys so unrelated policy pages never leak tasks into each other.
 */
async function findOpenReviewTasksForControls(baseUrl, controlKeys) {
  if (!controlKeys || controlKeys.length === 0) {
    return { tasks: [], controlKeys: new Set() };
  }
  const allOpenTasks = await searchIssues(buildFindOpenReviewTasksJql(), baseUrl);
  const { matchingTasks, openControlKeys } = filterTasksForControls(allOpenTasks, controlKeys);
  return { tasks: matchingTasks, controlKeys: openControlKeys };
}

/**
 * Full impact check (used by the trigger and the byline "Run check" button):
 * flag stale controls (label + comment) and open de-duplicated re-review
 * tasks assigned to each control's assignee. Updates the stored baseline.
 */
export async function runImpactCheck(pageId, { source = 'trigger' } = {}) {
  const { page, baseUrl, isEvidencePack, packMeta, baseline, recentPacks, impact } =
    await collectPageData(pageId);

  if (isEvidencePack) {
    return {
      page,
      impact,
      isEvidencePack: true,
      packMeta,
      baseline: null,
      recentPacks: [],
      changed: false,
      firstRun: false,
      createdTasks: [],
      flagged: [],
    };
  }

  const pLabel = policyLabel(pageId);

  // Ensure every discovered control carries the durable policy-<pageId> label.
  for (const item of impact.items) {
    if (!(item.labels || []).includes(pLabel)) {
      await updateLabels(item.key, { add: [pLabel] });
    }
  }

  // First sight of this page: establish the baseline, nothing to flag yet.
  if (!baseline) {
    await ledger.setBaseline(pageId, page.version);
    const nextBaseline = await ledger.getBaseline(pageId);
    return {
      page,
      impact,
      isEvidencePack: false,
      baseline: nextBaseline,
      recentPacks,
      changed: false,
      firstRun: true,
      createdTasks: [],
      flagged: [],
    };
  }
  if (page.version <= baseline.version) {
    return {
      page,
      impact,
      isEvidencePack: false,
      baseline,
      recentPacks,
      changed: false,
      firstRun: false,
      createdTasks: [],
      flagged: [],
    };
  }

  const pageControlKeys = impact.items.map((i) => i.key);
  const { controlKeys: openFor } = await findOpenReviewTasksForControls(baseUrl, pageControlKeys);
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
        'Please re-review the control against the current policy text, then attest it via ' +
          '"Approve" / "Mark controls reviewed" in the AuditReady byline on the policy page (or via @AuditReady Auditor in Rovo).',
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
    await updateLabels(item.key, { add: [STALE_LABEL, pLabel] });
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
  const nextBaseline = await ledger.getBaseline(pageId);
  return {
    page,
    impact,
    isEvidencePack: false,
    baseline: nextBaseline,
    recentPacks,
    changed: true,
    firstRun: false,
    createdTasks,
    flagged,
  };
}

/**
 * Link an existing Jira control issue directly to a policy page without
 * editing the Confluence page body (avoiding a spurious policy version bump
 * that would invalidate other controls' existing approvals).
 */
export async function linkControlToPolicy(pageId, rawIssueKey, { actorAccountId = null } = {}) {
  const issueKey = normalizeIssueKeyInput(rawIssueKey);
  if (!issueKey) {
    throw new Error('Enter a valid Jira issue key (for example, FIN-1).');
  }

  const baseUrl = await getSiteBaseUrl();
  const page = await getPage(pageId, baseUrl);
  if (parseEvidencePackMeta(page).isEvidencePack) {
    throw new Error('Cannot link controls to an generated evidence pack snapshot. Open the parent policy page instead.');
  }

  const found = await searchIssues(buildIssuesByKeysJql([issueKey]), baseUrl);
  if (found.length === 0) {
    throw new Error(`Jira issue ${issueKey} was not found on this site.`);
  }

  const stored = await ledger.getLinks(pageId);
  const alreadyLinked = stored.issueKeys.includes(issueKey);
  const issueKeys = mergeIssueKeys(stored.issueKeys, [issueKey]);
  const linkedVersions = { ...stored.linkedVersions };
  if (!(issueKey in linkedVersions)) {
    linkedVersions[issueKey] = page.version;
  }

  await updateLabels(issueKey, { add: [policyLabel(pageId)] });
  await ledger.setLinks(pageId, { issueKeys, linkedVersions });

  if (!alreadyLinked) {
    const actorName = (await lookupUserName(actorAccountId, pageId)) || actorAccountId || 'AuditReady';
    await addComment(
      issueKey,
      doc(
        richParagraph([
          { text: `AuditReady: Control linked to policy "` },
          { text: page.title, url: page.url || undefined },
          { text: `" at v${page.version} by ${actorName} (without bumping policy version).` },
        ]),
      ),
    );
  }

  const refreshed = await collectPageData(pageId);
  return { ...refreshed, linkedKey: issueKey, alreadyLinked };
}

/**
 * Generate (or regenerate) the audit evidence pack page for a policy page.
 * The pack is created as a child of the policy page so it lives next to the
 * policy it evidences. Returns {title, url, pageId, model, recentPacks}.
 */
export async function generateEvidencePack(
  pageId,
  { generatedBy = 'AuditReady', actorAccountId = null } = {},
) {
  const { page, baseUrl, isEvidencePack, impact, reviews } = await collectPageData(pageId);
  if (isEvidencePack) {
    throw new Error('This page is already an AuditReady evidence pack snapshot.');
  }

  const versions = await listPageVersions(pageId);
  const actorName = await lookupUserName(actorAccountId, pageId);
  const generatedByLabel =
    actorName && generatedBy === 'byline'
      ? `${actorName} (via AuditReady byline)`
      : generatedBy === 'rovo-agent'
        ? 'AuditReady Auditor (Rovo agent)'
        : actorName || generatedBy;

  const pageControlKeys = impact.items.map((i) => i.key);
  const { tasks } = await findOpenReviewTasksForControls(baseUrl, pageControlKeys);
  const openReviewTasks = tasks.map((t) => ({ key: t.key, summary: t.summary, url: t.url }));

  const model = buildEvidenceModel({
    page,
    versions,
    impact,
    reviews,
    openReviewTasks,
    generatedAt: new Date().toISOString(),
    generatedBy: generatedByLabel,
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

  const recentPacks = await ledger.recordEvidencePack(pageId, {
    pageId: String(created.id),
    title,
    url,
    policyVersion: model.currentVersion,
    verdict: model.verdict,
    readinessPct: model.readinessPct,
    generatedAt: model.generatedAt,
    generatedBy: generatedByLabel,
  });

  return { title, url, pageId: String(created.id), model, recentPacks };
}

/**
 * Record that one, several, or all controls of a policy page were re-reviewed
 * at the current policy version; clears stale labels, posts an audit trail
 * comment on each control, and comments + transitions matching open re-review
 * tasks to Done.
 */
export async function markControlsReviewed(
  pageId,
  { issueKeys = null, reviewedBy = null, note = null } = {},
) {
  const { page, baseUrl, isEvidencePack, baseline, impact } = await collectPageData(pageId);
  if (isEvidencePack) {
    throw new Error('Cannot record control reviews on an evidence pack snapshot.');
  }

  let targetItems = impact.items;
  if (Array.isArray(issueKeys) && issueKeys.length > 0) {
    const requested = new Set(
      issueKeys.map((k) => normalizeIssueKeyInput(k)).filter(Boolean),
    );
    targetItems = impact.items.filter((i) => requested.has(i.key));
  }
  const keys = targetItems.map((i) => i.key);
  const reviewedByName = await lookupUserName(reviewedBy, pageId);
  const reviewerLabel = reviewedByName || reviewedBy || 'AuditReady reviewer';
  const cleanNote = note && String(note).trim() ? String(note).trim().slice(0, 280) : null;

  if (keys.length > 0) {
    await ledger.recordReviews(pageId, keys, page.version, reviewedBy, {
      reviewedByName,
      note: cleanNote,
    });
  }

  const pLabel = policyLabel(pageId);
  for (const item of targetItems) {
    const hadStale = item.needsReview || (item.labels || []).includes(STALE_LABEL);
    const hasPolicy = (item.labels || []).includes(pLabel);
    if (hadStale || !hasPolicy) {
      await updateLabels(item.key, {
        add: hasPolicy ? [] : [pLabel],
        remove: hadStale ? [STALE_LABEL] : [],
      });
    }
    await addComment(
      item.key,
      doc(
        richParagraph([
          { text: 'AuditReady attestation: Control verified against policy "' },
          { text: page.title, url: page.url || undefined },
          {
            text:
              `" v${page.version} by ${reviewerLabel}.` +
              (cleanNote ? ` Note: ${cleanNote}` : ''),
          },
        ]),
      ),
    );
  }

  // Close any open re-review tasks for the attested controls.
  const closedTasks = [];
  if (keys.length > 0) {
    const { tasks: openTasks } = await findOpenReviewTasksForControls(baseUrl, keys);
    for (const task of openTasks) {
      await addComment(
        task.key,
        doc(
          paragraph(
            `AuditReady: Linked control re-attested against "${page.title}" v${page.version} by ${reviewerLabel}.` +
              (cleanNote ? ` Note: ${cleanNote}` : ''),
          ),
        ),
      );
      const closed = await transitionIssueToDone(task.key);
      if (closed) closedTasks.push(task.key);
    }
  }

  if (!baseline || baseline.version < page.version) {
    await ledger.setBaseline(pageId, page.version);
  }

  const refreshed = await collectPageData(pageId);
  return {
    page,
    impact: refreshed.impact,
    baseline: refreshed.baseline,
    recentPacks: refreshed.recentPacks,
    markedCount: keys.length,
    markedKeys: keys,
    closedTasks,
  };
}

/** Backwards-compatible alias: mark every linked control on the page reviewed. */
export async function markAllReviewed(pageId, options = {}) {
  return markControlsReviewed(pageId, options);
}
