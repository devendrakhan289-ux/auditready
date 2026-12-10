# AuditReady Deployment & Verification Result

## 1. Demo Site & App Information
- **Demo Site Name**: `one-atlas-sllr`
- **Demo Site URL**: https://one-atlas-sllr.atlassian.net
- **Demo Site Status**: `active`
- **Demo Site Expires**: `2027-03-08`
- **Atlassian Account**: Ritian Liu (`devendrakhan289@gmail.com`, Account ID `712020:defb5d78-4831-4ff1-a1b4-4a75e1b14549`)
- **Developer Space**: `AuditReady` (`217c412b-9b8c-470c-bb0d-fb3f60b2e888`)
- **Forge App ID**: `ari:cloud:ecosystem::app/3ceef6e6-aa54-4ef6-9d67-f525e7ab40a8`
- **Deployed Version**: `2.1.0` (`development` environment, Runs on Atlassian eligible)
- **Installations (`development`)**:
  - Confluence (`one-atlas-sllr.atlassian.net`): `2984863f-8fb3-4d90-97e5-0ae1de8660b0` (Up-to-date)
  - Jira (`one-atlas-sllr.atlassian.net`): `8550c74d-9748-4159-99b4-69829c33d353` (Up-to-date)
- **Developer Console**: https://developer.atlassian.com/console/myapps/3ceef6e6-aa54-4ef6-9d67-f525e7ab40a8/monitoring/installations

---

## 2. Code & Manifest Changes Made During Deployment

### `manifest.yml` (approved by user before editing)
1. **App ID**: Replaced placeholder ID with registered ID `ari:cloud:ecosystem::app/3ceef6e6-aa54-4ef6-9d67-f525e7ab40a8` (via `forge register`).
2. **Byline module**: Changed `confluence:contentByline` to `confluence:contentBylineItem` and added `render: native` for UI Kit 2 (`src/frontend/index.jsx`).
3. **Function keys shortened to ≤ 23 chars** (and synced in `action` references):
   - `generate-evidence-pack-fn` → `gen-evidence-pack-fn`
   - `mark-controls-reviewed-fn` → `mark-reviewed-fn`
4. **Rovo `action` schema fixes**:
   - Added `name` and `actionVerb` to all 3 actions:
     - `get-change-impact`: `name: Get change impact`, `actionVerb: GET`
     - `generate-evidence-pack`: `name: Generate evidence pack`, `actionVerb: CREATE`
     - `mark-controls-reviewed`: `name: Mark controls reviewed`, `actionVerb: UPDATE`
   - Added required `description: The Confluence page ID of the policy document.` to `inputs.pageId` on all 3 actions.
5. **Scopes**: Preserved all 5 original scopes and added the 3 standard Confluence scopes required by Forge lint for Confluence v2 REST endpoints and Confluence page triggers:
   - Kept: `storage:app`, `read:confluence-content.all`, `write:confluence-content`, `read:jira-work`, `write:jira-work`
   - Added: `read:confluence-content.summary`, `read:page:confluence`, `write:page:confluence`
   - **Red lines respected**: Zero Teamwork Graph scopes added, zero external fetch backends added, zero paid features enabled.

### `src/index.js` (runtime bug fix discovered during Step 8)
- **Issue**: Because `package.json` uses `"type": "module"`, importing the CommonJS `@forge/resolver` package via `import Resolver from '@forge/resolver'` caused the byline resolver to fail at runtime with `ForgeAppError: There was an error invoking the function - out_namespaceObject is not a constructor`.
- **Fix**: Unwrapped the default export defensively (`import ResolverPkg from '@forge/resolver'; const Resolver = ResolverPkg.default || ResolverPkg;`), verified `npm test` (27/27) and `forge lint` (0 errors), and redeployed as `v2.1.0`.

---

## 3. Step-by-Step Execution Summary

| Step | Task | Result | Details |
|---|---|---|---|
| 1 | Environment check | **PASS** | Installed Node.js `v22.23.5` and npm `10.9.9` via `nvm` (added nvm init to `~/.zshrc`). |
| 2 | Install `@forge/cli` | **PASS** | Installed `@forge/cli` `16.1.0` globally. |
| 3 | API token & `forge login` | **PASS** | Logged in as Ritian Liu (`devendrakhan289@gmail.com`) via clipboard stdin; clipboard cleared afterward; token never written to any file. |
| 4 | Provision demo site | **PASS** | Provisioned `one-atlas-sllr` (`https://one-atlas-sllr.atlassian.net`, expires `2027-03-08`). |
| 5 | `npm install` & `npm test` | **PASS** | 27/27 unit tests passed. |
| 6 | `forge register` & `forge lint` | **PASS** | Created Developer Space `AuditReady`, registered App ID, fixed manifest lint errors (with user confirmation); final `forge lint`: **0 errors** (1 deprecation warning for `@forge/api` storage → `@forge/kvs`), `npm test`: **27/27 passed**. |
| 7 | `forge deploy` & `forge install` | **PASS** | Deployed to `development` (`v2.0.0`, then `v2.1.0` after resolver fix); installed on both Confluence and Jira on `one-atlas-sllr.atlassian.net`. |
| 8 | Seed data & end-to-end verification | **PASS** | All seed data created and every acceptance criterion verified (details below). |
| 9 | Write `DEPLOY-RESULT.md` & report | **PASS** | Final report written to `repo/DEPLOY-RESULT.md`. |

---

## 4. Step 8 Verification Results (All Passed)

### Seed Data Created
- **Jira Project**: `FIN` ("Financial Compliance", Kanban board: https://one-atlas-sllr.atlassian.net/jira/software/projects/FIN/boards/179)
- **Control Tasks** (all assigned to Ritian Liu):
  - `FIN-1`: `Dual authorisation for payments above $10,000`
  - `FIN-2`: `Quarterly user access review`
  - `FIN-3`: `Sanctions screening list refresh`
- **Confluence Policy Page**:
  - Space: `My first space` (`MFS`), Page ID: `3375106`
  - Current URL (v3): https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/3375106/Payments+Policy+v3

### Acceptance Criteria Checked
1. **Byline panel & baseline / Mark controls reviewed**:
   - After fixing `src/index.js` (`v2.1.0`), the **AuditReady (Development)** byline panel loaded cleanly with counts, controls table (`FIN-1/2/3`), and all 3 action buttons (`Run impact check`, `Generate evidence pack`, `Mark controls reviewed`).
   - Clicked `Run impact check` → succeeded.
   - Clicked `Mark controls reviewed` at v2 → `Marked 3 control(s) reviewed at policy v2.` All 3 controls transitioned to `Current` (`3 current, 0 stale, 0 never reviewed`).
2. **Policy edit trigger, stale flags, comments, and re-review task deduplication**:
   - Editing page `3375106` (v1 → v2, and after review v2 → v3) triggered `avi:confluence:updated:page` automatically.
   - `FIN-1`, `FIN-2`, `FIN-3` all received `auditready-stale` and `policy-3375106` labels plus explanatory `AuditReady (trigger)` comments.
   - Exactly **3** re-review Tasks were created (1 per control, assigned to Ritian Liu): `FIN-4`, `FIN-5`, `FIN-6` (with `auditready-review` and `for-control-FIN-1`/`2`/`3` labels).
   - Running `Run impact check` again and editing to v3 produced **0 duplicate re-review tasks** (board total remained exactly 6 issues: `FIN-1`..`FIN-6`).
   - Byline panel on v3 accurately showed `3 linked control(s): 0 current, 3 stale, 0 never reviewed.`
3. **Evidence pack generation**:
   - Triggered both via Rovo action (v2 → Page ID `3506178`: https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/3506178/Audit+evidence+pack+Payments+Policy+v2+v2+2026-12-08) and via the byline **Generate evidence pack** button (v3 → Page ID `3637250`: https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/3637250/Audit+evidence+pack+Payments+Policy+v3+v3+2026-12-08).
   - Verified child page `3637250` contains:
     - **Policy change timeline**: v3, v2, v1 with timestamps
     - **Linked control status**: `FIN-1/2/3` marked `STALE — APPROVAL PREDATES CURRENT POLICY` (reviewed at v2 vs current v3)
     - **Approval trail (AuditReady review ledger)**: `FIN-1/2/3` recorded at `v2` by `712020:defb5d78-4831-4ff1-a1b4-4a75e1b14549`
     - **Open re-review tasks**: `FIN-4`, `FIN-5`, `FIN-6`
4. **Rovo Agent (`@AuditReady Auditor`)**:
   - Tested `@AuditReady Auditor` in Rovo Chat with page ID `3375106`.
   - Action input parameters (`pageId: "3375106"`) worked cleanly with no envelope/parameter errors:
     - `Get change impact` returned accurate live status for `FIN-1/2/3` on both v1 (`Current`) and v2 (`Never Reviewed`).
     - `Generate evidence pack` prompted confirmation and created evidence pack child page `3506178` cleanly.
   - **Minor observation**: Two `AuditReady Auditor` entries appeared in the Rovo agent selector (purple icon = the Forge app agent that invokes actions properly; green icon = did not invoke Forge actions and answered generically from page text). When recording the demo video, select the purple-icon `AuditReady Auditor`.

---

## 5. Remaining / Follow-Up Items
- **Security housekeeping**: The API token created in Step 3 was accidentally pasted into the chat prompt by the user; recommend revoking/rotating it at https://id.atlassian.com/manage-profile/security/api-tokens after confirming no further CLI sessions need it.
- **Git commit**: Local fixes in `manifest.yml` and `src/index.js` (plus this `DEPLOY-RESULT.md`) are currently uncommitted in `/Users/haoliu/auditready/repo`; review and commit/push if desired (never commit tokens).
- **Optional deprecation cleanup**: `forge lint` reports 1 non-blocking warning in `src/lib/ledger.js` (`storage` from `@forge/api` deprecated in favor of `@forge/kvs`).
- **Next steps from `DEPLOY-TODO.md` (outside `TASK-DEPLOY.md` scope)**:
  - Deploy to `production` and generate the Sharing installation link in Developer Console for Codegeist judges.
  - Record and upload the public YouTube demo video (< 5 min, English).
  - Submit on Devpost before the Codegeist 2026 deadline.

## Installation link
- **Production Version**: `2.1.0` (verified in Atlassian Developer Console: `Last deployed to production: Dec 9, 2026 16:29:38 UTC` by `Ritian Liu`; `development` environment at `2.2.0` deployed `Dec 9, 2026 16:08:39 UTC` — Runs on Atlassian eligible, `forge lint` 0 errors / 0 warnings, 33/33 unit tests passing)
- **Distribution Status**: `Sharing with anyone` (Confluence + Jira; not listed on Marketplace)
- **Installation Link**:

```
https://developer.atlassian.com/console/install/3ceef6e6-aa54-4ef6-9d67-f525e7ab40a8?signature=AYABeDGL13QjZnIbOPl1qMeCMkwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBFfch8YpzRvBQy3984T%2BccQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBUgyztO7wwdcxAz8AIBEIA7lsaSvLnE2GEA0tixGUPOM0fcDpzyBiH41tsIMFNb%2F7mAVa6Kz1PVqabHkhGX%2Fz%2F8EC%2FJ7u6Exg6VevEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG9%2FIP%2BtZoTBkSw8ej9kFv9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMnpas9ggyOcDSceT5AgEQgDunlz%2FsEu5frMZZZ9%2FBvumsr5zz285ONqhLG4%2FetbX05QcnuHHV1e40VHCXW9ceykz%2BMHI4feSHG6701wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKxHYpQzzxrMYuMmVmKJooAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwHMmQFCk81V8J4RLcCARCAO%2B5vHkH09pBSV10Jr0ntAajoFeCuAcBjFg6C22agUUwlmg%2BHmzOXOvx6557CohHmJsvvhf1zwUkdtolLAgAAAAAMAAAQAAAAAAAAAAAAAAAAAE%2BWu9DQxPb5nS%2FfE88OTsD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKKyudreHlDDvNbGAlr9USFxBakH7ich5elT7gu0LSIr5dADb46JeZj0onlSBkISAj0xfLvz3tZq%2BJbuMhVn92DM%2FI%3D&product=confluence&product=jira
```

---

## 6. Post-Submission Optimization & Re-Verification (`2026-12-09 / 2026-12-10`)

### Summary of Improvements Shipped (`manifest.yml` scopes unchanged)
1. **Human Author & Reviewer Display Name Resolution (Zero Extra Scopes)**:
   - Resolved Confluence timeline `Author` and review ledger `Reviewed by` display names (`Ritian Liu` instead of raw Atlassian account IDs `712020:...`) using Confluence content version `by.displayName` (`/wiki/rest/api/content/{id}/version`) and Jira issue user metadata under existing scopes.
2. **Closed-Loop Per-Control & Bulk Review Attestation**:
   - Added per-row `Approve` actions alongside bulk `Mark controls reviewed`, posting audit-trail comments to Jira controls and automatically commenting + transitioning open `auditready-review` tasks to `Done`.
3. **Zero-Version-Bump Control Linking & Modern Jira URL Parsing**:
   - Added `+ Link control` in the Confluence byline to bind existing Jira controls without editing policy text (preventing spurious policy version bumps), plus key extraction for `/issues/KEY` and Kanban `?selectedIssue=KEY` URLs.
4. **Cross-Policy Task Isolation & Evidence Pack Trigger Exclusion**:
   - Scoped open re-review task queries strictly to the current policy's linked controls (`filterTasksForControls`), and excluded generated Evidence Pack snapshot pages from policy change triggers (with a dedicated snapshot banner in the byline).
5. **Storage Migration & Test Coverage**:
   - Migrated `src/lib/ledger.js` from deprecated `@forge/api` `storage` to `@forge/kvs` (`forge lint`: **0 errors, 0 warnings**).
   - Expanded Node unit test suite from **27/27** to **33/33** passing tests.

### Live Re-Verification on `one-atlas-sllr.atlassian.net`
- **Policy Page (`3375106`)**: Upgraded raw URLs to native Confluence inline Jira Smart Cards (`v4`): https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/3375106
- **Per-Row & Bulk Attestation + Jira Task Auto-Close**: Verified `Approve` on `FIN-1` (`1 current, 2 stale`, auto-closed `FIN-4` / `FIN-7`) and `Mark controls reviewed` (`3 current, 0 stale`, `Audit ready · 100%`, all `FIN-4..FIN-7` transitioned to `Done` on board `179`).
- **Evidence Packs Verified**:
  - Mixed-state snapshot (`v3`, `33%` readiness, `Ritian Liu` verified in Timeline `Author` and Approval trail `Reviewed by`): https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/4096002/Audit+evidence+pack+Payments+Policy+v3+v3+2026-12-09
  - Full-readiness snapshot (`v4`, `100%` readiness, `3 current, 0 open tasks`): https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/4325378/Audit+evidence+pack+Payments+Policy+v4+2026-12-09
- **Rovo Agent (`@AuditReady Auditor`, purple icon)**: Verified `Get change impact` on page `3375106` returning `Policy Version: 4` (and `v6` after English UI refresh), `Overall Status: Ready (100% readiness)`, `3 current, 0 stale`, and linking the latest evidence pack.
- **Production Deployment (Developer Console Verified)**:
  - `production`: **App version `2.1.0`**, `Last deployed to production: Dec 9, 2026 16:29:38 UTC`, `Status: Success`, `Distribution status: Sharing with anyone` (same 8 least-privilege scopes; existing Sharing installation link installs `2.1.0` directly).
  - `development`: **App version `2.2.0`**, `Last deployed: Dec 9, 2026 16:08:39 UTC`, Jira & Confluence installations on `one-atlas-sllr.atlassian.net` both `2.2.0` (`Up to date`).
- **Pure-English UI, 1080p Screenshots & 2:15 Demo Video Assets (`2026-12-10`)**:
  - Switched Atlassian account UI language to `English (US)` and renamed `FIN` Kanban workflow statuses/columns in place to `To Do` / `In Progress` / `Done` (zero Chinese text remaining across Confluence, Jira, Evidence Packs, or Rovo Chat; `v6` Evidence Pack verified at https://one-atlas-sllr.atlassian.net/wiki/spaces/MFS/pages/4653057/Audit+evidence+pack+Payments+Policy+v6+2026-12-09).
  - Exported 5 publication-ready `1920x1080` (16:9) pure-English screenshots (`01-policy-byline-stale.png` .. `05-policy-byline-audit-ready.png`) and rendered the `2:15.5` (`135.53s`) `1920x1080` 30fps English walkthrough video (`auditready-demo-en.mp4`) + synced captions (`auditready-demo-en.srt`).
  - **Public YouTube Demo Video (`2:16`, 1080p, English)**: https://youtu.be/UugC0XS_jwE (`AuditReady — Live Demo: Audit-Ready Controls for Confluence, Jira & Rovo | Codegeist 2026`, published `2026-12-10` on channel `fksky` / `@DevendraKhan-e8w1t`, Visibility: `Public`).
