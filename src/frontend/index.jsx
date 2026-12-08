import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';

/**
 * AuditReady byline panel (confluence:contentByline).
 * Shows the audit state of the page being viewed and the three human actions:
 * run impact check, generate evidence pack, mark controls reviewed.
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

const App = () => {
  const [pageId, setPageId] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [pack, setPack] = useState(null);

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
      setError(`Failed to load AuditReady status: ${err}`);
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
      setError(`${name} failed: ${err}`);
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
        content: <Lozenge appearance={stateAppearance(item.state)}>{stateText(item.state)}</Lozenge>,
      },
    ],
  }));

  return (
    <Stack space="space.200">
      <Heading as="h3">AuditReady — policy v{status.currentVersion}</Heading>
      <Text>
        {status.total} linked control(s): {status.currentCount} current, {status.staleCount} stale,{' '}
        {status.neverReviewedCount} never reviewed.
      </Text>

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

      <Inline space="space.100">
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
              (r) => `Marked ${r.markedCount} control(s) reviewed at policy v${status.currentVersion}.`,
            )
          }
        >
          {busy === 'Mark controls reviewed' ? 'Marking…' : 'Mark controls reviewed'}
        </Button>
      </Inline>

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
          No controls linked yet. Add Jira issue macros or /browse/ links to this page body, or label
          issues policy-{status.pageId}.
        </Text>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
