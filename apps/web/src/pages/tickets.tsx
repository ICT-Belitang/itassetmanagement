import { conditionLabel, ticketStatusLabel } from '@itam/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useGet, useSend } from '../api';
import { code, day, rupiah, time } from '../format';
import type { Ticket } from '../types';
import {
  Button,
  Columns,
  Dialog,
  Facts,
  Form,
  Input,
  labels,
  Loaded,
  NumberInput,
  Page,
  Panel,
  Select,
  Table,
  Tabs,
  Tag,
  TextArea,
  textLink,
  TicketBadge,
  useCan,
} from '../ui';
import { AssetField, useMaster, VendorField } from './fields';

export function TicketsPage() {
  const [state, setState] = useState<'open' | 'closed'>('open');
  const [adding, setAdding] = useState(false);
  const query = useGet<Ticket[]>(`/tickets?state=${state}`);
  const canEdit = useCan('staff');
  return (
    <Page
      title="Perbaikan"
      action={canEdit && <Button onClick={() => setAdding(true)}>Buat tiket</Button>}
    >
      <Tabs
        label="Status tiket"
        value={state}
        onChange={setState}
        options={[
          ['open', 'Berjalan'],
          ['closed', 'Sudah ditutup'],
        ]}
      />
      <Loaded query={query}>
        {(rows) => (
          <Table
            rows={rows}
            to={(r) => `/perbaikan/${r.id}`}
            empty={
              state === 'open'
                ? 'Tidak ada perbaikan yang berjalan.'
                : 'Belum ada tiket yang ditutup.'
            }
            columns={[
              { head: 'Masalah', cell: (r) => r.title, phone: 'title' },
              {
                head: 'Aset',
                cell: (r) => (
                  <span>
                    <Tag>{r.assetTag}</Tag> {r.assetName}
                  </span>
                ),
              },
              { head: 'Status', cell: (r) => <TicketBadge status={r.status} />, phone: 'end' },
              { head: 'Vendor', cell: (r) => r.vendor },
              { head: 'Dibuka', cell: (r) => day(r.openedAt) },
              { head: 'Biaya', cell: (r) => rupiah(r.cost), right: true },
            ]}
          />
        )}
      </Loaded>
      {adding && <NewTicket onClose={() => setAdding(false)} />}
    </Page>
  );
}

function NewTicket({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const send = useSend((r) => void navigate(`/perbaikan/${r.id}`));
  return (
    <Dialog open onClose={onClose} title="Buat tiket perbaikan">
      <Form
        onSubmit={(body) => send.mutate({ path: '/tickets', body })}
        error={send.error}
        busy={send.isPending}
        submit="Buat tiket"
        onCancel={onClose}
      >
        <AssetField />
        <Input
          label="Masalah"
          name="title"
          required
          maxLength={120}
          placeholder="Contoh: layar berkedip"
        />
        <TextArea label="Keterangan" name="description" maxLength={2000} />
      </Form>
    </Dialog>
  );
}

export function TicketPage() {
  const { id = '' } = useParams();
  const query = useGet<Ticket>(`/tickets/${id}`);
  const canEdit = useCan('staff');
  const t = query.data;
  return (
    <Page
      title={t ? `${code('PB', t.number)} ${t.title}` : 'Tiket'}
      heading={t?.title}
      back={['/perbaikan', 'daftar perbaikan']}
    >
      <Loaded query={query}>
        {(x) => (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
            <Panel title={code('PB', x.number)} action={<TicketBadge status={x.status} />}>
              <p className="mb-5">
                <Link to={`/aset/${x.assetId}`} className={textLink}>
                  <Tag>{x.assetTag}</Tag> {x.assetName}
                </Link>
              </p>
              {x.description && <p className="mb-5 whitespace-pre-line">{x.description}</p>}
              <Facts
                items={[
                  ['Site', x.site],
                  ['Pemegang', x.employee ?? 'Tidak ada'],
                  ['Dibuka', time(x.openedAt)],
                  ['Oleh', x.openedBy],
                  ['Vendor', x.vendor ?? 'Dikerjakan sendiri'],
                  ['Biaya', rupiah(x.cost)],
                  ...(x.closedAt ? [['Ditutup', time(x.closedAt)] as [string, string | null]] : []),
                ]}
              />
              {x.resolution && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-sm text-soft">Hasil pekerjaan</p>
                  <p className="whitespace-pre-line">{x.resolution}</p>
                </div>
              )}
            </Panel>
            {canEdit && !x.closedAt && <Update key={x.id} ticket={x} />}
          </div>
        )}
      </Loaded>
    </Page>
  );
}

function Update({ ticket: t }: { ticket: Ticket }) {
  const master = useMaster();
  const [status, setStatus] = useState(t.status);
  const send = useSend();
  const done = status === 'done';
  const closing = done || status === 'cancelled';
  return (
    <Panel title="Perbarui tiket">
      <Loaded query={master}>
        {(m) => (
          <Form
            onSubmit={(body) => send.mutate({ path: `/tickets/${t.id}`, method: 'PUT', body })}
            error={send.error}
            busy={send.isPending}
            submit={closing ? 'Tutup tiket' : 'Simpan'}
          >
            <Select
              label="Status"
              name="status"
              required
              value={status}
              onChange={(e) => setStatus(e.target.value as Ticket['status'])}
              options={labels(ticketStatusLabel)}
              hint={
                closing
                  ? `Tiket akan ditutup dan aset kembali ${t.employee ? 'dipakai' : 'tersedia'}.`
                  : undefined
              }
            />
            <VendorField vendors={m.vendors} value={t.vendorId} required={status === 'at_vendor'} />
            <NumberInput
              label="Biaya (Rp)"
              name="cost"
              defaultValue={t.cost ?? ''}
              hint="Angka saja, tanpa titik."
            />
            <TextArea
              key={String(done)}
              label="Hasil pekerjaan"
              name="resolution"
              required={done}
              maxLength={2000}
              defaultValue={t.resolution ?? ''}
            />
            {closing && (
              <Columns>
                <Select
                  label="Kondisi aset sekarang"
                  name="condition"
                  required
                  defaultValue={t.assetCondition}
                  options={labels(conditionLabel)}
                />
              </Columns>
            )}
          </Form>
        )}
      </Loaded>
    </Panel>
  );
}
