# AuditReady — audit evidence packs for policy changes

**Codegeist 2026 · Apps for Specialized Industries (financial services / compliance) · bonus target: Best Agents**

AuditReady connects the two places regulated teams already work in — Confluence
(policy documents) and Jira (controls and approvals) — and answers the question
auditors always ask and nobody can answer quickly:

> *"This policy changed last month. Which controls are still approved against the
> old text, and where is the evidence?"*

## What it does

1. **Watches policy pages.** A Forge product trigger fires on every Confluence
   page create/update. The first time AuditReady sees a page it records a
   baseline version; later edits run an impact check automatically.
2. **Finds the controls.** Jira issues linked from the page body (Jira issue
   macros or `/browse/KEY` links) or labelled `policy-<pageId>` are the page's
   controls. Body-linked issues get the label too, so the map survives edits.
3. **Flags stale approvals.** AuditReady keeps a review ledger per page. A
   control whose last recorded review predates the current policy version is
   flagged: it gets the `auditready-stale` label, an explanatory comment, and a
   de-duplicated **re-review task** (assigned to the control's assignee).
4. **Generates the evidence pack in one click.** A child page of the policy with
   the full change timeline, control status table (with status lozenges), the
   approval trail from the ledger, and open re-review tasks.
5. **Answers auditors in chat.** A Rovo agent ("AuditReady Auditor") exposes the
   same pipeline as actions: *get change impact*, *generate evidence pack*,
   *mark controls reviewed*.

Every page shows an **AuditReady byline panel** with live counts (current /
stale / never reviewed) and buttons for the three human actions: *Run impact
check*, *Generate evidence pack*, *Mark controls reviewed*.

## How "stale" is decided (transparent by design)

A control's effective reviewed version is the version in the review ledger, or —
if it was never marked reviewed — the policy version at which it was linked.
`effective < current policy version` ⇒ the control needs re-review. No ML, no
hidden heuristics; the rule is printed inside every evidence pack.

## Architecture

```
Confluence page edit ──► trigger (avi:confluence:updated:page)
                              │
                              ▼
   byline UI (UI Kit) ──► resolver ──┐
   Rovo agent ──► actions ───────────┤
                                     ▼
                          lib/orchestrate.js   (pipeline)
                                     │
              ┌──────────────────────┼───────────────────────┐
              ▼                      ▼                       ▼
        lib/linking.js         lib/impact.js           lib/evidence.js
        (pure: key/JQL)        (pure: staleness)       (pure: pack model
                                                        + storage XHTML)
              │                      │                       │
              └──────────────┬───────┴───────────┬───────────┘
                             ▼                   ▼
                        lib/api.js          lib/ledger.js
                   (Confluence/Jira REST)   (Forge Storage)
```

Pure modules (`linking`, `impact`, `evidence`, `adf`) have **no Forge imports**
and are covered by unit tests that run with plain Node — no Atlassian account
needed:

```bash
npm test        # 27 tests, node:test, zero extra dependencies
```

Teamwork Graph is intentionally **not** a core dependency (its scopes require an
org admin to install, which would add friction for judges using an installation
link). `src/lib/teamwork-graph.js` is an interface stub documenting how it would
slot in as an optional enhancement for the TWG bonus track.

## Permissions (least privilege)

`storage:app`, `read:confluence-content.all`, `write:confluence-content`,
`read:jira-work`, `write:jira-work`. No external fetch backends, no Forge LLM
(the agent uses Rovo), no Teamwork Graph scopes.

## Local development & deployment

Prerequisites: Node.js 22+, an Atlassian account, an API token
(id.atlassian.com → Security → API tokens). Full account-side checklist:
**DEPLOY-TODO.md**.

```bash
# 1. Install the Forge CLI (one-time, on the deploy machine)
npm install -g @forge/cli

# 2. Log in with your Atlassian email + API token
forge login

# 3. In this directory: install deps and mint the real app id
npm install
forge register            # writes the app id into manifest.yml (replaces placeholder)

# 4. Sanity checks
npm test
forge lint

# 5. Deploy, then install on your (demo) site
forge deploy
forge install             # pick the development environment + your site

# 6. Iterate with a tunnel (hot reload + local logs) while developing
forge tunnel

# After any manifest scope change:
forge deploy && forge install --upgrade
```

> The demo site matters: a free developer site has **no Rovo**. Provision the
> CLI demo site (seeded, includes Jira + Confluence + Rovo) as described in
> DEPLOY-TODO.md step 3, and install AuditReady there for the agent demo.

## Seed data for a reproducible demo

Create this once on the demo site (project key example: `FIN`):

1. **Jira issues** (project `FIN`, type Task):
   - `FIN-1` "Dual authorisation for payments above $10,000" — assign to yourself.
   - `FIN-2` "Quarterly user access review" — assign to yourself.
   - `FIN-3` "Sanctions screening list refresh".
2. **Confluence page** "Payments Policy v1" in any space:
   - A few paragraphs of plausible policy text.
   - Insert Jira issue macros (or plain `/browse/FIN-1` style links) for
     `FIN-1`, `FIN-2`, `FIN-3`.
3. Open the page → the AuditReady byline appears → **Run impact check**
   (first run records the baseline).
4. **Mark controls reviewed** (ledger now at v1).
5. Edit the page (change a limit, bump to v2) and save → within moments the
   trigger flags all three controls stale and opens three re-review tasks.
6. **Generate evidence pack** → child page with timeline + status + trail.

## Demo video walkthrough (< 5 minutes, YouTube **public**)

| Time | Shot | Narration beats |
|---|---|---|
| 0:00–0:30 | Title + the policy page | The problem: policy in Confluence, controls in Jira, audit evidence assembled by hand. |
| 0:30–1:15 | Byline panel, linked controls | Linking model (macros/links/label), ledger idea, baseline on first run. |
| 1:15–2:15 | Edit the policy → save → Jira board | Trigger fires: stale labels, comments, re-review tasks appear, assigned to owners. |
| 2:15–3:00 | Mark controls reviewed → edit again | Only genuinely-outdated controls get flagged; dedupe shown (no duplicate tasks). |
| 3:00–4:00 | Generate evidence pack | Walk the pack: timeline, status lozenges, approval trail, open tasks. |
| 4:00–4:45 | Rovo chat | Ask the agent "which controls are stale after the latest policy change?" and "generate an evidence pack". |
| 4:45–5:00 | Close | Who it's for (regulated finance teams), what's next. |

Record screen-only (no face needed), English narration or captions, no
third-party music/logos.

## Judges' quickstart (also used as Devpost testing instructions)

1. Open the installation link and install AuditReady on your test site
   (Jira + Confluence required; Rovo only for the agent part).
2. Create two Task issues in any Jira project.
3. Create a Confluence page, write any "policy" text, and link both issues
   (Jira issue macro or a link to each issue).
4. On the page, find the **AuditReady** byline → *Run impact check*, then
   *Mark controls reviewed*.
5. Edit and save the page. Check the two issues: both now carry the
   `auditready-stale` label, a comment, and each has a re-review task.
6. Back on the page, *Generate evidence pack* and open the created child page.
7. (Optional, needs Rovo) Ask Rovo: "Which controls are stale after the latest
   policy change?" with this page's ID.

## Known limitations / TODOs

- Action handler input envelope is read defensively; confirm against a real
  Rovo invocation during the first `forge tunnel` session (noted in
  `src/actions.js`).
- Author display names in the timeline use the v1 user endpoint best-effort;
  failures degrade to account IDs.
- Review tasks assume issue type `Task` exists in the control's project
  (true for standard Jira projects); a project using custom schemes may need
  the type made configurable.
- Evidence packs are snapshots; regenerating creates a new child page (by
  design — auditors want point-in-time artefacts).
- Optional: Teamwork Graph supplement for link discovery (stub in place);
  scheduled weekly stale sweep; Jira Service Management approval integration.

## License

MIT-style, for hackathon purposes. All submission materials must be in English
(Codegeist rules); the demo video must be public on YouTube.
