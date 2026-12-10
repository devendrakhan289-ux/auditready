# AuditReady — audit evidence packs for policy changes

**Codegeist 2026 · Apps for Specialized Industries (financial services / compliance) · bonus target: Best Agents**

AuditReady connects the two places regulated teams already work in — Confluence
(policy documents) and Jira (controls and approvals) — and answers the question
auditors always ask and nobody can answer quickly:

> *"This policy changed last month. Which controls are still approved against the
> old text, and where is the evidence?"*

## Install (judges' installation link)

[**Install AuditReady on your Atlassian site**](https://developer.atlassian.com/console/install/3ceef6e6-aa54-4ef6-9d67-f525e7ab40a8?signature=AYABeDGL13QjZnIbOPl1qMeCMkwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBFfch8YpzRvBQy3984T%2BccQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBUgyztO7wwdcxAz8AIBEIA7lsaSvLnE2GEA0tixGUPOM0fcDpzyBiH41tsIMFNb%2F7mAVa6Kz1PVqabHkhGX%2Fz%2F8EC%2FJ7u6Exg6VevEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG9%2FIP%2BtZoTBkSw8ej9kFv9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMnpas9ggyOcDSceT5AgEQgDunlz%2FsEu5frMZZZ9%2FBvumsr5zz285ONqhLG4%2FetbX05QcnuHHV1e40VHCXW9ceykz%2BMHI4feSHG6701wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKxHYpQzzxrMYuMmVmKJooAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwHMmQFCk81V8J4RLcCARCAO%2B5vHkH09pBSV10Jr0ntAajoFeCuAcBjFg6C22agUUwlmg%2BHmzOXOvx6557CohHmJsvvhf1zwUkdtolLAgAAAAAMAAAQAAAAAAAAAAAAAAAAAE%2BWu9DQxPb5nS%2FfE88OTsD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKKyudreHlDDvNbGAlr9USFxBakH7ich5elT7gu0LSIr5dADb46JeZj0onlSBkISAj0xfLvz3tZq%2BJbuMhVn92DM%2FI%3D&product=confluence&product=jira)

Requires Jira + Confluence on the site; Rovo is only needed for the agent part.
See "Judges' quickstart" below for a 2-minute test drive.

## What it does

1. **Watches policy pages.** A Forge product trigger fires on every Confluence
   page create/update. The first time AuditReady sees a policy page it records a
   baseline version; later edits run an impact check automatically (generated
   evidence pack child pages are automatically excluded from policy triggers).
2. **Finds and links controls without spurious version bumps.** Jira issues
   linked from the page body (Jira issue macros, Smart Links, `/browse/KEY`,
   `/issues/KEY`, or Kanban `?selectedIssue=KEY` URLs) or labelled
   `policy-<pageId>` are discovered automatically. You can also bind an existing
   Jira control directly from `+ Link control` in the byline without editing the
   policy text (avoiding a version bump that would invalidate sibling approvals).
3. **Flags stale approvals.** AuditReady keeps a review ledger per policy page in
   Forge KVS. Any control whose last recorded review predates the current policy
   version gets the `auditready-stale` label, an explanatory Jira comment, and a
   de-duplicated **re-review task** assigned to the control's owner.
4. **Closes the loop on attestation (per-control or bulk).** Approving an
   individual control (`Approve`) or all controls (`Mark controls reviewed`)
   records the reviewer and policy version in the ledger, clears
   `auditready-stale`, posts an audit-trail comment on the control, and
   automatically transitions matching open re-review tasks to `Done`.
5. **Generates the evidence pack in one click.** Creates a child page under the
   policy containing the compliance verdict lozenge, readiness score, full policy
   change timeline (with human author names), linked control status table,
   approval trail from the ledger, and open re-review tasks scoped strictly to
   that policy's controls.
6. **Answers auditors in chat.** A Rovo agent (**AuditReady Auditor**) exposes the
   exact same pipeline through three actions: *Get change impact*, *Generate
   evidence pack*, and *Mark controls reviewed*.

Every policy page shows an **AuditReady byline panel** with a readiness progress
bar, live counts (current / stale / never reviewed), per-row `Approve` actions,
and one-click access to the latest generated evidence pack.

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
npm test        # 33 tests, node:test, zero extra dependencies
forge lint      # 0 errors, 0 warnings
```

Teamwork Graph is intentionally **not** a core dependency (its scopes require an
org admin to install, which would add friction for judges using an installation
link). `src/lib/teamwork-graph.js` is an interface stub documenting how it would
slot in as an optional enhancement for the TWG bonus track.

## Permissions (least privilege, Runs on Atlassian)

`storage:app`, `read:confluence-content.all`, `read:confluence-content.summary`,
`write:confluence-content`, `read:page:confluence`, `write:page:confluence`,
`read:jira-work`, `write:jira-work`. Zero external fetch egress, zero Forge LLM
calls (the conversational layer uses Rovo), and zero Teamwork Graph scopes.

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

## Demo video

Public demo on YouTube: **https://youtu.be/UugC0XS_jwE**

End-to-end flow demonstrated:
1. **Policy edit → automatic impact check**: Edit a Confluence policy page and save; the Forge trigger flags stale controls in Jira (`auditready-stale` label + explanatory comment) and opens one de-duplicated re-review task per control.
2. **One-click Audit Evidence Pack**: Generate a point-in-time Confluence child page with the compliance verdict, policy version timeline, control status lozenges, approval trail, and open re-review tasks.
3. **Rovo Agent (`@AuditReady Auditor`)**: Query change impact and generate evidence packs conversationally through the same underlying orchestration pipeline.
4. **Control attestation & loop closure**: Approve individual controls or mark all controls reviewed; stale flags clear and open Jira re-review tasks transition automatically to `Done`.

## Judges' quickstart (also used as Devpost testing instructions)

1. Open the installation link above and install AuditReady on your test site
   (Jira + Confluence required; Rovo only for the agent part). It installs the
   production Forge build — no org-admin Teamwork Graph approval or external
   egress is required.
2. Create two `Task` issues in any Jira project.
3. Create a Confluence page, write any policy text, and link both issues (Jira
   issue macro / Smart Card, `/browse/KEY` link, or `+ Link control` inside the
   AuditReady byline).
4. On the page, open the **AuditReady** byline → *Run impact check*, then
   *Mark controls reviewed* (all linked controls are now attested at `v1`).
5. Edit and save the page (`v2`). Check the two Jira issues: both now carry the
   `auditready-stale` label, an explanatory comment, and each has one open
   re-review task.
6. Back on the page, click *Generate evidence pack* and open the created child
   page (or click `Approve` on one control first to see mixed `Current` + `Stale`
   states and automatic closure of that control's re-review task).
7. *(Optional, needs Rovo)* Open Rovo Chat, select the **purple-icon**
   **AuditReady Auditor** agent (if two entries appear, pick the purple Forge app
   icon — a green generic entry will not invoke Forge actions), and ask:
   *"Which controls are stale after the latest policy change?"* with this page's ID.

## Known limitations / TODOs

- Author and reviewer display names are resolved from Confluence content version
  metadata and Jira issue user fields under least-privilege content/work scopes
  (no separate user-profile scope required); if neither product returns a display
  name, AuditReady falls back cleanly to the account ID.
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
