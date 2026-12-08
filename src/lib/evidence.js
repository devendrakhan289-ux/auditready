/**
 * Pure logic: assemble the audit evidence pack model and render it as
 * Confluence storage-format XHTML. No Forge imports — unit-testable.
 *
 * The pack contains:
 *  1. Header: policy page, current version, generation time, counts.
 *  2. Policy change timeline (every recorded version: number, date, author).
 *  3. Linked control status table (state incl. stale / never-reviewed).
 *  4. Approval trail (AuditReady review ledger entries).
 *  5. Open re-review tasks.
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stateLabel(state) {
  switch (state) {
    case 'current':
      return 'Current';
    case 'stale':
      return 'STALE — approval predates current policy';
    case 'never-reviewed':
      return 'NEVER REVIEWED';
    default:
      return String(state);
  }
}

function stateColour(state) {
  switch (state) {
    case 'current':
      return 'Green';
    case 'stale':
      return 'Red';
    case 'never-reviewed':
      return 'Yellow';
    default:
      return 'Grey';
  }
}

function statusMacro(state) {
  return (
    `<ac:structured-macro ac:name="status" ac:schema-version="1">` +
    `<ac:parameter ac:name="colour">${stateColour(state)}</ac:parameter>` +
    `<ac:parameter ac:name="title">${escapeHtml(stateLabel(state))}</ac:parameter>` +
    `</ac:structured-macro>`
  );
}

/**
 * Build the evidence model from collected data.
 * @param {object} args
 * @param {object} args.page       {id, title, url, spaceKey}
 * @param {Array}  args.versions   [{number, createdAt, authorName, message}] any order
 * @param {object} args.impact     result of computeImpact()
 * @param {object} args.reviews    ledger map issueKey -> {reviewedVersion, reviewedAt, reviewedBy}
 * @param {Array}  args.openReviewTasks [{key, summary, url}]
 * @param {string} args.generatedAt  ISO timestamp
 * @param {string} args.generatedBy  'trigger' | 'byline' | 'rovo-agent' | ...
 */
export function buildEvidenceModel({ page, versions = [], impact, reviews = {}, openReviewTasks = [], generatedAt, generatedBy }) {
  const timeline = [...versions].sort((a, b) => b.number - a.number);
  const approvalTrail = impact.items
    .filter((item) => reviews[item.key])
    .map((item) => ({
      controlKey: item.key,
      reviewedVersion: reviews[item.key].reviewedVersion,
      reviewedAt: reviews[item.key].reviewedAt || null,
      reviewedBy: reviews[item.key].reviewedBy || null,
    }))
    .sort((a, b) => a.controlKey.localeCompare(b.controlKey));

  return {
    page: { id: page.id, title: page.title, url: page.url || null, spaceKey: page.spaceKey || null },
    currentVersion: impact.currentVersion,
    generatedAt,
    generatedBy: generatedBy || 'AuditReady',
    counts: {
      total: impact.total,
      current: impact.currentCount,
      stale: impact.staleCount,
      neverReviewed: impact.neverReviewedCount,
      needsReview: impact.needsReviewCount,
      openReviewTasks: openReviewTasks.length,
    },
    timeline,
    controls: impact.items,
    approvalTrail,
    openReviewTasks,
  };
}

/** Title for the generated evidence pack page. */
export function evidencePageTitle(model, dateStr) {
  return `Audit evidence pack — ${model.page.title} — v${model.currentVersion} — ${dateStr}`;
}

/** Render the model as Confluence storage-format XHTML. */
export function renderEvidenceStorageFormat(model) {
  const parts = [];

  parts.push(`<h1>Audit evidence pack</h1>`);
  parts.push(
    `<p>Policy page: <strong>${escapeHtml(model.page.title)}</strong> (page ID ${escapeHtml(model.page.id)})` +
      ` &middot; Current policy version: <strong>v${model.currentVersion}</strong>` +
      ` &middot; Generated: ${escapeHtml(model.generatedAt)} by ${escapeHtml(model.generatedBy)} (AuditReady).</p>`,
  );
  parts.push(
    `<p>Linked controls: <strong>${model.counts.total}</strong> &middot; ` +
      `Current: <strong>${model.counts.current}</strong> &middot; ` +
      `Stale: <strong>${model.counts.stale}</strong> &middot; ` +
      `Never reviewed: <strong>${model.counts.neverReviewed}</strong> &middot; ` +
      `Open re-review tasks: <strong>${model.counts.openReviewTasks}</strong></p>`,
  );

  parts.push(`<h2>Policy change timeline</h2>`);
  if (model.timeline.length === 0) {
    parts.push(`<p>No version history available.</p>`);
  } else {
    const rows = model.timeline
      .map(
        (v) =>
          `<tr><td>v${v.number}</td><td>${escapeHtml(v.createdAt || '')}</td>` +
          `<td>${escapeHtml(v.authorName || v.authorId || '')}</td><td>${escapeHtml(v.message || '')}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table><tbody><tr><th>Version</th><th>Date</th><th>Author</th><th>Version comment</th></tr>${rows}</tbody></table>`,
    );
  }

  parts.push(`<h2>Linked control status</h2>`);
  if (model.controls.length === 0) {
    parts.push(
      `<p>No linked controls found. Link Jira issues from the policy page body ` +
        `(Jira issue macro or a /browse/KEY link), or label issues <code>policy-${escapeHtml(model.page.id)}</code>.</p>`,
    );
  } else {
    const rows = model.controls
      .map(
        (c) =>
          `<tr><td>${escapeHtml(c.key)}</td><td>${escapeHtml(c.summary || '')}</td>` +
          `<td>${escapeHtml(c.status || '')}</td><td>${escapeHtml(c.assigneeName || 'Unassigned')}</td>` +
          `<td>${c.reviewedVersion !== null && c.reviewedVersion !== undefined ? `v${c.reviewedVersion}` : '—'}</td>` +
          `<td>${statusMacro(c.state)}<br />${escapeHtml(c.reason)}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table><tbody><tr><th>Control</th><th>Summary</th><th>Jira status</th><th>Assignee</th>` +
        `<th>Reviewed at policy version</th><th>Audit state</th></tr>${rows}</tbody></table>`,
    );
  }

  parts.push(`<h2>Approval trail (AuditReady review ledger)</h2>`);
  if (model.approvalTrail.length === 0) {
    parts.push(`<p>No reviews recorded yet. Use "Mark controls reviewed" on the policy page once re-review is complete.</p>`);
  } else {
    const rows = model.approvalTrail
      .map(
        (a) =>
          `<tr><td>${escapeHtml(a.controlKey)}</td><td>v${a.reviewedVersion}</td>` +
          `<td>${escapeHtml(a.reviewedAt || '')}</td><td>${escapeHtml(a.reviewedBy || '')}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table><tbody><tr><th>Control</th><th>Reviewed at policy version</th><th>Reviewed at</th><th>Reviewed by</th></tr>${rows}</tbody></table>`,
    );
  }

  parts.push(`<h2>Open re-review tasks</h2>`);
  if (model.openReviewTasks.length === 0) {
    parts.push(`<p>None.</p>`);
  } else {
    const items = model.openReviewTasks
      .map((t) => `<li>${escapeHtml(t.key)} — ${escapeHtml(t.summary || '')}</li>`)
      .join('');
    parts.push(`<ul>${items}</ul>`);
  }

  parts.push(
    `<p><em>Generated by AuditReady. A control is flagged when its last recorded review ` +
      `predates the current policy version; controls linked at the current version start out current.</em></p>`,
  );

  return parts.join('\n');
}
