/**
 * Thin wrappers over the Confluence / Jira REST APIs via @forge/api.
 * Everything returns normalized plain objects so the pure logic in
 * impact.js / evidence.js never sees raw API shapes.
 */

import api, { route } from '@forge/api';

let cachedBaseUrl = null;

/** Site base URL (e.g. https://your-site.atlassian.net) via Jira serverInfo. */
export async function getSiteBaseUrl() {
  if (cachedBaseUrl) return cachedBaseUrl;
  const res = await api.asApp().requestJira(route`/rest/api/3/serverInfo`);
  if (!res.ok) throw new Error(`serverInfo failed: ${res.status}`);
  const info = await res.json();
  cachedBaseUrl = info.baseUrl.replace(/\/$/, '');
  return cachedBaseUrl;
}

export function issueBrowseUrl(baseUrl, issueKey) {
  return `${baseUrl}/browse/${issueKey}`;
}

const userNameCache = new Map();

function rememberUser(userObj) {
  if (!userObj || typeof userObj !== 'object') return;
  const id = userObj.accountId;
  const name = userObj.displayName || userObj.publicName || null;
  if (id && name) userNameCache.set(String(id), String(name));
}

/** Normalize a raw Jira issue into the shape the pure logic expects. */
export function normalizeIssue(issue, baseUrl) {
  const fields = issue.fields || {};
  rememberUser(fields.assignee);
  rememberUser(fields.reporter);
  rememberUser(fields.creator);
  return {
    key: issue.key,
    summary: fields.summary || '',
    status: fields.status ? fields.status.name : '',
    statusCategory: fields.status && fields.status.statusCategory ? fields.status.statusCategory.key : '',
    assigneeName: fields.assignee ? fields.assignee.displayName : null,
    assigneeAccountId: fields.assignee ? fields.assignee.accountId : null,
    labels: fields.labels || [],
    url: baseUrl ? issueBrowseUrl(baseUrl, issue.key) : null,
  };
}

const ISSUE_FIELDS = ['summary', 'status', 'assignee', 'reporter', 'creator', 'labels'];

/** Run a JQL search (Jira REST v3 /search/jql) and return normalized issues. */
export async function searchIssues(jql, baseUrl) {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, fields: ISSUE_FIELDS, maxResults: 100 }),
  });
  if (!res.ok) throw new Error(`JQL search failed (${res.status}): ${await res.text()}`);
  const data = await res.json();
  return (data.issues || []).map((issue) => normalizeIssue(issue, baseUrl));
}

/** Create a Jira issue. descriptionAdf must be an ADF doc (see lib/adf.js). */
export async function createIssue({ projectKey, summary, descriptionAdf, labels = [], assigneeAccountId = null }) {
  const fields = {
    project: { key: projectKey },
    summary,
    issuetype: { name: 'Task' },
    labels,
  };
  if (descriptionAdf) fields.description = descriptionAdf;
  if (assigneeAccountId) fields.assignee = { accountId: assigneeAccountId };

  const res = await api.asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new Error(`Create issue failed (${res.status}): ${await res.text()}`);
  const created = await res.json();
  return created.key;
}

/** Add a comment (ADF body) to an issue. */
export async function addComment(issueKey, adfBody) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adfBody }),
  });
  if (!res.ok) throw new Error(`Add comment failed on ${issueKey} (${res.status}): ${await res.text()}`);
}

/** Add and/or remove labels on an issue. */
export async function updateLabels(issueKey, { add = [], remove = [] } = {}) {
  const labelOps = [
    ...add.map((label) => ({ add: label })),
    ...remove.map((label) => ({ remove: label })),
  ];
  if (labelOps.length === 0) return;
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: labelOps } }),
  });
  if (!res.ok) throw new Error(`Update labels failed on ${issueKey} (${res.status}): ${await res.text()}`);
}

/**
 * Best-effort transition of an open Jira re-review task to a "Done" status
 * category when its parent control has been re-attested. Returns true if
 * transitioned, false if no Done transition is available on the workflow.
 */
export async function transitionIssueToDone(issueKey) {
  try {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`);
    if (!res.ok) return false;
    const data = await res.json();
    const transitions = data.transitions || [];
    const doneTransition =
      transitions.find((t) => t.to && t.to.statusCategory && t.to.statusCategory.key === 'done') ||
      transitions.find((t) => /done|complete|resolve|close|完成/i.test(t.name || ''));
    if (!doneTransition) return false;

    const postRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transition: { id: doneTransition.id } }),
    });
    return postRes.ok;
  } catch {
    return false;
  }
}

/**
 * Fetch a Confluence page (API v2) with its storage-format body.
 * Returns {id, title, spaceId, spaceKey, version, body, url}.
 */
export async function getPage(pageId, baseUrl) {
  const res = await api
    .asApp()
    .requestConfluence(route`/api/v2/pages/${pageId}?body-format=storage`);
  if (!res.ok) throw new Error(`Get page ${pageId} failed (${res.status}): ${await res.text()}`);
  const page = await res.json();

  let url = null;
  if (page._links && page._links.webui) {
    url = page._links.webui.startsWith('http') ? page._links.webui : `${baseUrl}/wiki${page._links.webui}`;
  }
  return {
    id: String(page.id),
    title: page.title || '',
    spaceId: page.spaceId ? String(page.spaceId) : null,
    spaceKey: null, // v2 pages payload has no space key; not needed by the pipeline
    version: page.version ? page.version.number : 1,
    body: page.body && page.body.storage ? page.body.storage.value || '' : '',
    url,
  };
}

/**
 * Version history of a page, normalized, unsorted.
 * Prefers Confluence REST v1 content versions (`/wiki/rest/api/content/{id}/version`)
 * because it embeds `by.displayName` directly under existing content-read scopes,
 * and falls back to API v2 `/api/v2/pages/{id}/versions` if needed.
 */
export async function listPageVersions(pageId) {
  try {
    const v1Res = await api
      .asApp()
      .requestConfluence(route`/wiki/rest/api/content/${pageId}/version?limit=50`);
    if (v1Res.ok) {
      const v1Data = await v1Res.json();
      const v1Results = v1Data.results || [];
      if (v1Results.length > 0) {
        return Promise.all(
          v1Results.map(async (v) => {
            rememberUser(v.by);
            const authorId = (v.by && v.by.accountId) || null;
            const inlineName = (v.by && (v.by.displayName || v.by.publicName)) || null;
            return {
              number: v.number,
              createdAt: v.when || null,
              message: v.message || '',
              authorId,
              authorName: inlineName || (authorId ? await lookupUserName(authorId) : null),
            };
          }),
        );
      }
    }
  } catch {
    // Fall back to v2 endpoint below.
  }

  const res = await api
    .asApp()
    .requestConfluence(route`/api/v2/pages/${pageId}/versions?limit=50`);
  if (!res.ok) throw new Error(`List versions for ${pageId} failed (${res.status}): ${await res.text()}`);
  const data = await res.json();
  const versions = data.results || [];

  // Best-effort author display names; failures fall back to the account id.
  return Promise.all(
    versions.map(async (v) => ({
      number: v.number,
      createdAt: v.createdAt || null,
      message: v.message || '',
      authorId: v.authorId || null,
      authorName: v.authorId ? await lookupUserName(v.authorId).catch(() => null) : null,
    })),
  );
}

export async function lookupUserName(accountId, pageId = null) {
  if (!accountId || typeof accountId !== 'string') return null;
  if (accountId === 'rovo-agent') return 'AuditReady Auditor (Rovo)';
  if (!accountId.includes(':') && accountId.length < 20) return accountId;
  if (userNameCache.has(accountId)) return userNameCache.get(accountId);
  if (pageId) {
    await listPageVersions(pageId).catch(() => null);
    if (userNameCache.has(accountId)) return userNameCache.get(accountId);
  }
  return null;
}

/** Create a Confluence page (API v2) from storage-format XHTML. */
export async function createPage({ spaceId, parentId, title, storageValue }) {
  const payload = {
    spaceId,
    status: 'current',
    title,
    body: { representation: 'storage', value: storageValue },
  };
  if (parentId) payload.parentId = parentId;

  const res = await api.asApp().requestConfluence(route`/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Create page failed (${res.status}): ${await res.text()}`);
  return res.json();
}
