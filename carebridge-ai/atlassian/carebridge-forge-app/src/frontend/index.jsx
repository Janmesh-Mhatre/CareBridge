import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Badge, Link, SectionMessage, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    invoke('getIssueContext')
      .then((res) => setData(res))
      .catch((err) => setData({ found: false, error: err?.message || 'Failed to load context' }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <Text>Loading CareBridge operational context…</Text>;
  }

  if (data?.error) {
    return (
      <SectionMessage appearance="warning" title="CareBridge Sync Unavailable">
        <Text>{data.error}</Text>
      </SectionMessage>
    );
  }

  if (data && data.configured === false) {
    return (
      <SectionMessage appearance="information" title="CareBridge Backend Not Configured">
        <Text>{data.message}</Text>
      </SectionMessage>
    );
  }

  if (!data?.found) {
    return (
      <Text>
        This issue ({data?.external_key || 'unknown'}) is not linked to a CareBridge record.
      </Text>
    );
  }

  return (
    <Stack space="space.100">
      <Text>
        CareBridge ID: {data.carebridge_id || 'N/A'} · Type: {data.resource_type}
      </Text>
      <Text>
        Operational Status: <Badge appearance="primary">{data.operational_status || 'unknown'}</Badge>
      </Text>
      <Text>
        Sync Status: <Badge appearance={data.sync_status === 'synced' ? 'added' : 'removed'}>{data.sync_status}</Badge>
      </Text>
      {data.due_date && <Text>Due Date: {data.due_date}</Text>}
      {data.category && <Text>Category: {data.category}</Text>}
      {data.last_error && (
        <SectionMessage appearance="error" title="Last Sync Error">
          <Text>{data.last_error}</Text>
        </SectionMessage>
      )}
      {data.dashboard_url && (
        <Link href={data.dashboard_url}>Open in CareBridge Doctor Dashboard</Link>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
