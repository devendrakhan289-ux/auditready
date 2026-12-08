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

/** Normalize a raw Jira issue into the shape the pure logic expects. */
export function normalizeIssue(issue, baseUrl) {
  const fields = issue.fields || {};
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

const ISSUE_FIELDS = ['summary', 'status', 'assignee', 'labels'];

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

/** Version history of a page (API v2), normalized, unsorted. */
export async function listPageVersions(pageId) {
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

async function lookupUserName(accountId) {
  const res = await api.asApp().requestConfluence(route`/rest/api/user?accountId=${accountId}`);
  if (!res.ok) return null;
  const user = await res.json();
  return user.displayName || user.publicName || null;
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
