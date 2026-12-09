/**
 * Product trigger handler: Confluence page created / updated.
 * Event payload shape (avi:confluence:updated:page) carries the content in
 * `event.content` — read defensively and bail out quietly on anything else.
 */

import { runImpactCheck } from './lib/orchestrate.js';

export async function pageChangedHandler(event) {
  const content = (event && event.content) || {};
  const pageId = content.id || (event && (event.pageId || event.contentId));

  if (!pageId) {
    console.log('AuditReady trigger: no page id in event, skipping.', JSON.stringify(event || {}));
    return;
  }
  if (content.type && content.type !== 'page') {
    console.log(`AuditReady trigger: ignoring content type ${content.type}.`);
    return;
  }

  try {
    const result = await runImpactCheck(String(pageId), { source: 'trigger' });
    if (result.isEvidencePack) {
      console.log(`AuditReady trigger: skipping evidence pack snapshot page ${pageId}.`);
      return;
    }
    console.log(
      `AuditReady trigger: page ${pageId} v${result.page.version} changed=${result.changed} ` +
        `flagged=${result.flagged.length} tasks=${result.createdTasks.length}`,
    );
  } catch (err) {
    // Never throw out of a trigger — log and let the byline "Run check"
    // button act as the manual retry path.
    console.error(`AuditReady trigger failed for page ${pageId}:`, err);
  }
}
