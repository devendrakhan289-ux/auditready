/**
 * OPTIONAL enhancement stub — Teamwork Graph.
 *
 * The scope report for Codegeist 2026 deliberately keeps Teamwork Graph OUT
 * of the core path: TWG scopes are per-object and fine-grained, and apps
 * carrying them need an organization admin to install, which adds friction
 * for judges evaluating via an installation link.
 *
 * If a future iteration wants the "Best Teamwork Graph integration" bonus,
 * implement `fetchRelatedObjects` against the TWG GraphQL endpoint and use
 * the results to *supplement* (never replace) the body/label linking in
 * linking.js. The rest of the pipeline (impact, evidence) consumes plain
 * issue keys and would not need to change.
 *
 * TODO(codegeist-bonus): implement when targeting the TWG bonus track.
 * Required extra scopes would include read:graph:issue:jira and friends —
 * do NOT add them to manifest.yml for the main submission.
 */

export async function fetchRelatedObjects(/* ari */) {
  // Not implemented by design — see note above.
  return [];
}

export const teamworkGraphEnabled = false;
