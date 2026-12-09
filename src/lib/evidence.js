/**
 * Pure logic: assemble the audit evidence pack model and render it as
 * Confluence storage-format XHTML. No Forge imports — unit-testable.
 *
 * The pack contains:
 *  1. Executive compliance summary banner (verdict lozenge, readiness %, drift, regulatory scope).
 *  2. Policy change timeline (every recorded version: number, date, author, comment).
 *  3. Linked control status table (clickable keys, state lozenges, reviewed version).
 *  4. Approval trail (AuditReady review ledger entries with human reviewer names & notes).
 *  5. Open re-review tasks (scoped to this policy's controls, with clickable links).
 */

import { evidencePackMarker } from './constants.js';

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

function statusLozenge(colour, title) {
  return (
    `<ac:structured-macro ac:name="status" ac:schema-version="1">` +
    `<ac:parameter ac:name="colour">${colour}</ac:parameter>` +
    `<ac:parameter ac:name="title">${escapeHtml(title)}</ac:parameter>` +
    `</ac:structured-macro>`
  );
}

function statusMacro(state) {
  return statusLozenge(stateColour(state), stateLabel(state));
}

function verdictMeta(verdict, counts, currentVersion) {
  if (verdict === 'ready') {
    return {
      macro: 'info',
      colour: 'Green',
      label: `AUDIT READY — ALL ${counts.total} CONTROL(S) ATTESTED AT v${currentVersion}`,
    };
  }
  if (verdict === 'action-required') {
    return {
      macro: 'warning',
      colour: 'Red',
      label: `ACTION REQUIRED — ${counts.needsReview} OF ${counts.total} CONTROL(S) OUTDATED OR UNREVIEWED`,
    };
  }
  return {
    macro: 'info',
    colour: 'Yellow',
    label: 'UNMAPPED POLICY — NO LINKED JIRA CONTROLS',
  };
}

function linkOrEscaped(label, url) {
  const safeLabel = escapeHtml(label);
  if (!url) return safeLabel;
  return `<a href="${escapeHtml(url)}">${safeLabel}</a>`;
}

/**
 * Build the evidence model from collected data.
 * @param {object} args
 * @param {object} args.page       {id, title, url, spaceKey}
 * @param {Array}  args.versions   [{number, createdAt, authorName, message}] any order
 * @param {object} args.impact     result of computeImpact()
 * @param {object} args.reviews    ledger map issueKey -> {reviewedVersion, reviewedAt, reviewedBy, reviewedByName, note}
 * @param {Array}  args.openReviewTasks [{key, summary, url}]
 * @param {string} args.generatedAt  ISO timestamp
 * @param {string} args.generatedBy  'trigger' | 'byline' | 'rovo-agent' | ...
 */
export function buildEvidenceModel({
  page,
  versions = [],
  impact,
  reviews = {},
  openReviewTasks = [],
  generatedAt,
  generatedBy,
}) {
  const timeline = [...versions].sort((a, b) => b.number - a.number);
  const approvalTrail = impact.items
    .filter((item) => reviews[item.key])
    .map((item) => {
      const r = reviews[item.key];
      return {
        controlKey: item.key,
        controlUrl: item.url || null,
        reviewedVersion: r.reviewedVersion,
        reviewedAt: r.reviewedAt || null,
        reviewedBy: r.reviewedBy || null,
        reviewedByName: r.reviewedByName || null,
        note: r.note || null,
      };
    })
    .sort((a, b) => a.controlKey.localeCompare(b.controlKey));

  const verdict =
    impact.verdict ||
    (impact.total === 0 ? 'unmapped' : impact.needsReviewCount === 0 ? 'ready' : 'action-required');
  const readinessPct =
    impact.readinessPct !== undefined
      ? impact.readinessPct
      : impact.total === 0
        ? null
        : Math.round((impact.currentCount / impact.total) * 100);
  const maxVersionDrift = impact.maxVersionDrift || 0;

  return {
    page: { id: page.id, title: page.title, url: page.url || null, spaceKey: page.spaceKey || null },
    currentVersion: impact.currentVersion,
    generatedAt,
    generatedBy: generatedBy || 'AuditReady',
    verdict,
    readinessPct,
    maxVersionDrift,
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
  const vMeta = verdictMeta(model.verdict, model.counts, model.currentVersion);
  const policyLink = model.page.url
    ? `<strong><a href="${escapeHtml(model.page.url)}">${escapeHtml(model.page.title)}</a></strong>`
    : `<strong>${escapeHtml(model.page.title)}</strong>`;
  const readinessText =
    model.readinessPct === null
      ? 'No controls linked'
      : `${model.readinessPct}% (${model.counts.current}/${model.counts.total} attested at v${model.currentVersion})`;

  parts.push(evidencePackMarker(model.page.id, model.currentVersion));
  parts.push(`<h1>Audit evidence pack</h1>`);
  parts.push(
    `<p>${statusLozenge(vMeta.colour, vMeta.label)} &middot; ` +
      `Policy page: ${policyLink} (ID <code>${escapeHtml(model.page.id)}</code>) &middot; ` +
      `Current policy version: <strong>v${model.currentVersion}</strong> &middot; ` +
      `Generated: <code>${escapeHtml(model.generatedAt)}</code> by <strong>${escapeHtml(model.generatedBy)}</strong>.</p>`,
  );
  parts.push(
    `<p>Readiness: <strong>${escapeHtml(readinessText)}</strong> &middot; ` +
      `Linked controls: <strong>${model.counts.total}</strong> &middot; ` +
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
          `<tr><td><strong>v${v.number}</strong></td><td>${escapeHtml(v.createdAt || '')}</td>` +
          `<td>${escapeHtml(v.authorName || v.authorId || '')}</td><td>${escapeHtml(v.message || '—')}</td></tr>`,
      )
      .join('');
    parts.push(
      `<table><tbody><tr><th>Version</th><th>Date (UTC)</th><th>Author</th><th>Version comment</th></tr>${rows}</tbody></table>`,
    );
  }

  parts.push(`<h2>Linked control status</h2>`);
  if (model.controls.length === 0) {
    parts.push(
      `<p>No linked controls found. Link Jira issues from the policy page body ` +
        `(Jira issue macro or a /browse/KEY link), use "Link Jira control" in the AuditReady byline, ` +
        `or label issues <code>policy-${escapeHtml(model.page.id)}</code>.</p>`,
    );
  } else {
    const rows = model.controls
      .map(
        (c) =>
          `<tr><td><strong>${linkOrEscaped(c.key, c.url)}</strong></td><td>${escapeHtml(c.summary || '')}</td>` +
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
      .map((a) => {
        const reviewer = a.reviewedByName || a.reviewedBy || '—';
        const noteCell = a.note ? escapeHtml(a.note) : 'Attested against policy text';
        return (
          `<tr><td><strong>${linkOrEscaped(a.controlKey, a.controlUrl)}</strong></td>` +
          `<td>v${a.reviewedVersion}</td>` +
          `<td>${escapeHtml(a.reviewedAt || '')}</td>` +
          `<td>${escapeHtml(reviewer)}</td>` +
          `<td>${noteCell}</td></tr>`
        );
      })
      .join('');
    parts.push(
      `<table><tbody><tr><th>Control</th><th>Reviewed at policy version</th><th>Reviewed at (UTC)</th><th>Reviewed by</th><th>Attestation note</th></tr>${rows}</tbody></table>`,
    );
  }

  parts.push(`<h2>Open re-review tasks</h2>`);
  if (model.openReviewTasks.length === 0) {
    parts.push(`<p>None — no open re-review tasks remain for this policy's linked controls.</p>`);
  } else {
    const items = model.openReviewTasks
      .map((t) => `<li><strong>${linkOrEscaped(t.key, t.url)}</strong> — ${escapeHtml(t.summary || '')}</li>`)
      .join('');
    parts.push(`<ul>${items}</ul>`);
  }

  parts.push(
    `<p><em>Deterministic audit rule (AuditReady): A control's effective baseline is its last recorded ledger review ` +
      `version (or link-time policy version if never explicitly attested). Whenever effectiveVersion &lt; currentPolicyVersion, ` +
      `the control is deterministically flagged stale — zero ML heuristics, 100% reproducible point-in-time audit artifact.</em></p>`,
  );

  return parts.join('\n');
}
