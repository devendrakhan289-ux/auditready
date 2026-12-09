import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  HelperMessage,
  Inline,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';

/**
 * AuditReady byline panel (confluence:contentBylineItem).
 * Shows the audit state of the page being viewed, per-control or bulk review
 * attestation, zero-version-bump control linking, and evidence pack generation.
 */

function stateAppearance(state) {
  switch (state) {
    case 'current':
      return 'success';
    case 'stale':
      return 'removed';
    case 'never-reviewed':
      return 'inprogress';
    default:
      return 'default';
  }
}

function stateText(state) {
  switch (state) {
    case 'current':
      return 'Current';
    case 'stale':
      return 'Stale approval';
    case 'never-reviewed':
      return 'Never reviewed';
    default:
      return state;
  }
}

function verdictAppearance(verdict) {
  switch (verdict) {
    case 'ready':
      return 'success';
    case 'action-required':
      return 'removed';
    default:
      return 'inprogress';
  }
}

function verdictLabel(status) {
  if (status.verdict === 'ready') {
    return `Audit ready · ${status.readinessPct}%`;
  }
  if (status.verdict === 'action-required') {
    return `${status.needsReviewCount} need re-review`;
  }
  return 'No controls linked';
}

const App = () => {
  const [pageId, setPageId] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [pack, setPack] = useState(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkKeyInput, setLinkKeyInput] = useState('');

  useEffect(() => {
    view
      .getContext()
      .then((context) => {
        const id =
          context && context.extension && context.extension.content
            ? context.extension.content.id
            : null;
        if (id) setPageId(String(id));
        else setError('Could not determine the current page from the extension context.');
      })
      .catch((err) => setError(String(err)));
  }, []);

  const refresh = useCallback(async () => {
    if (!pageId) return;
    setError(null);
    try {
      setStatus(await invoke('getStatus', { pageId }));
    } catch (err) {
      setError(`Failed to load AuditReady status: ${err && err.message ? err.message : err}`);
    }
  }, [pageId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const runAction = async (name, fn, doneMessage) => {
    setBusy(name);
    setError(null);
    setNotice(null);
    try {
      const result = await fn();
      if (doneMessage) setNotice(doneMessage(result));
      await refresh();
      return result;
    } catch (err) {
      setError(`${name} failed: ${err && err.message ? err.message : err}`);
    } finally {
      setBusy('');
    }
  };

  if (error && !status) {
    return (
      <SectionMessage title="AuditReady" appearance="error">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!status) {
    return <Text>Loading AuditReady status…</Text>;
  }

  if (status.isEvidencePack) {
    const meta = status.packMeta || {};
    return (
      <SectionMessage title="AuditReady evidence pack snapshot" appearance="information">
        <Stack space="space.100">
          <Text>
            This page is a point-in-time audit evidence snapshot
            {meta.policyVersion ? ` recorded at policy v${meta.policyVersion}` : ''}. AuditReady
            automatically excludes evidence snapshots from policy change triggers.
          </Text>
          {meta.parentUrl && (
            <Text>
              Parent policy:{' '}
              <Link href={meta.parentUrl} openNewTab>
                {meta.parentTitle || `Page ${meta.parentPageId}`}
              </Link>
            </Text>
          )}
        </Stack>
      </SectionMessage>
    );
  }

  const rows = status.items.map((item) => ({
    key: item.key,
    cells: [
      {
        key: 'control',
        content: item.url ? (
          <Link href={item.url} openNewTab>
            {item.key}
          </Link>
        ) : (
          <Text>{item.key}</Text>
        ),
      },
      { key: 'summary', content: <Text>{item.summary}</Text> },
      { key: 'status', content: <Text>{item.status}</Text> },
      { key: 'assignee', content: <Text>{item.assigneeName || 'Unassigned'}</Text> },
      {
        key: 'state',
        content: (
          <Inline space="space.050" alignBlock="center" shouldWrap>
            <Lozenge appearance={stateAppearance(item.state)}>{stateText(item.state)}</Lozenge>
            {item.needsReview && (
              <Button
                appearance="subtle"
                spacing="compact"
                isDisabled={busy !== ''}
                onClick={() =>
                  runAction(
                    `Review ${item.key}`,
                    () => invoke('markReviewed', { pageId, issueKey: item.key }),
                    (r) =>
                      `Marked ${item.key} reviewed at policy v${status.currentVersion}` +
                      (r.closedTasks && r.closedTasks.length > 0
                        ? ` (closed ${r.closedTasks.join(', ')}).`
                        : '.'),
                  )
                }
              >
                {busy === `Review ${item.key}` ? '…' : 'Approve'}
              </Button>
            )}
          </Inline>
        ),
      },
    ],
  }));

  const latestPack =
    pack || (status.recentPacks && status.recentPacks.length > 0 ? status.recentPacks[0] : null);

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Heading as="h3">AuditReady — policy v{status.currentVersion}</Heading>
        <Lozenge appearance={verdictAppearance(status.verdict)}>{verdictLabel(status)}</Lozenge>
      </Inline>

      <Text>
        {status.total} linked control(s): {status.currentCount} current, {status.staleCount} stale,{' '}
        {status.neverReviewedCount} never reviewed.
      </Text>

      {status.total > 0 && (
        <ProgressBar
          ariaLabel="Control review readiness"
          value={status.currentCount / status.total}
          appearance={status.needsReviewCount === 0 ? 'success' : 'default'}
        />
      )}

      {notice && (
        <SectionMessage title="Done" appearance="confirmation">
          <Text>{notice}</Text>
        </SectionMessage>
      )}
      {error && (
        <SectionMessage title="AuditReady error" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {pack && (
        <SectionMessage title="Evidence pack created" appearance="confirmation">
          <Text>
            {pack.url ? (
              <Link href={pack.url} openNewTab>
                {pack.title}
              </Link>
            ) : (
              pack.title
            )}
          </Text>
        </SectionMessage>
      )}

      <Inline space="space.100" shouldWrap>
        <Button
          appearance="primary"
          isDisabled={busy !== ''}
          onClick={() =>
            runAction('Run impact check', () => invoke('runCheck', { pageId }), (r) =>
              r.firstRun
                ? 'Baseline recorded for this page. Future edits will be checked automatically.'
                : r.changed
                  ? `Policy change processed: flagged ${(r.flagged || []).length}, opened ${(r.createdTasks || []).length} re-review task(s).`
                  : 'No policy version change since the last check.',
            )
          }
        >
          {busy === 'Run impact check' ? 'Running…' : 'Run impact check'}
        </Button>
        <Button
          isDisabled={busy !== ''}
          onClick={() =>
            runAction('Generate evidence pack', async () => {
              const result = await invoke('generateEvidencePack', { pageId });
              setPack(result);
              return result;
            })
          }
        >
          {busy === 'Generate evidence pack' ? 'Generating…' : 'Generate evidence pack'}
        </Button>
        <Button
          isDisabled={busy !== '' || status.needsReviewCount === 0}
          onClick={() =>
            runAction(
              'Mark controls reviewed',
              () => invoke('markReviewed', { pageId }),
              (r) =>
                `Marked ${r.markedCount} control(s) reviewed at policy v${status.currentVersion}` +
                (r.closedTasks && r.closedTasks.length > 0
                  ? ` and closed ${r.closedTasks.length} open re-review task(s).`
                  : '.'),
            )
          }
        >
          {busy === 'Mark controls reviewed' ? 'Marking…' : 'Mark controls reviewed'}
        </Button>
        <Button
          appearance="subtle"
          isDisabled={busy !== ''}
          onClick={() => setShowLinkInput((prev) => !prev)}
        >
          {showLinkInput ? 'Cancel' : '+ Link control'}
        </Button>
      </Inline>

      {showLinkInput && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Textfield
            isCompact
            placeholder="Jira issue key (e.g. FIN-1)"
            value={linkKeyInput}
            onChange={(e) =>
              setLinkKeyInput(typeof e === 'string' ? e : e && e.target ? e.target.value : '')
            }
          />
          <Button
            appearance="primary"
            isDisabled={busy !== '' || !linkKeyInput.trim()}
            onClick={() =>
              runAction(
                'Link control',
                async () => {
                  const res = await invoke('linkControl', { pageId, issueKey: linkKeyInput });
                  setLinkKeyInput('');
                  setShowLinkInput(false);
                  return res;
                },
                (r) =>
                  r.alreadyLinked
                    ? `${r.linkedKey} is already linked to this policy.`
                    : `Linked ${r.linkedKey} at policy v${status.currentVersion} without bumping the policy version.`,
              )
            }
          >
            {busy === 'Link control' ? 'Linking…' : 'Link'}
          </Button>
        </Inline>
      )}

      {rows.length > 0 ? (
        <Box>
          <DynamicTable
            head={{
              cells: [
                { key: 'control', content: 'Control' },
                { key: 'summary', content: 'Summary' },
                { key: 'status', content: 'Jira status' },
                { key: 'assignee', content: 'Assignee' },
                { key: 'state', content: 'Audit state' },
              ],
            }}
            rows={rows}
          />
        </Box>
      ) : (
        <Text>
          No controls linked yet. Add Jira issue macros or /browse/ links to this page body, click
          "+ Link control" above, or label issues policy-{status.pageId}.
        </Text>
      )}

      {!pack && latestPack && latestPack.url && (
        <HelperMessage>
          Latest evidence pack:{' '}
          <Link href={latestPack.url} openNewTab>
            {latestPack.title}
          </Link>
        </HelperMessage>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
