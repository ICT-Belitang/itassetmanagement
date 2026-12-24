import { parseScan } from '@itam/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api';
import { Page, Problem } from '../ui';
import { Scanner } from './scanner';

export function ScanPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const find = async (text: string) => {
    const tag = parseScan(text);
    if (!tag)
      return setError(
        new Error('Ini bukan label aset. Pindai QR yang bertuliskan "BPR, Aset IT".'),
      );
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>(`/assets/by-tag/${tag}`);
      void navigate(`/aset/${id}`);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Pindai label">
      <p className="mb-5 max-w-prose">Buka data aset dari label QR yang menempel di barangnya.</p>
      <div className="space-y-5">
        <Problem error={error} />
        <Scanner onScan={(t) => void find(t)} busy={busy} />
      </div>
    </Page>
  );
}
