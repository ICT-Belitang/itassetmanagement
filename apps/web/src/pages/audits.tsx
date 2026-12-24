import {
  auditResultLabel,
  auditStatusLabel,
  assetStatusLabel,
  type AssetStatus,
  type AuditResult,
} from '@itam/shared';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useGet, useSend } from '../api';
import { code, day, time } from '../format';
import type { Audit, AuditDetail } from '../types';
import {
  Badge,
  Button,
  Check,
  Dialog,
  Form,
  Input,
  inputClass,
  Loaded,
  Page,
  Problem,
  ResultBadge,
  Table,
  Tabs,
  Tag,
  useCan,
} from '../ui';
import { PlaceFields, useMaster } from './fields';
import { Scanner } from './scanner';

const total = (a: Audit) => a.pending + a.found + a.misplaced + a.missing;
const place = (a: Audit) => [a.site, a.location ?? 'seluruh lokasi'].join(', ');

export function AuditsPage() {
  const query = useGet<Audit[]>('/audits');
  const canEdit = useCan('staff');
  const [open, setOpen] = useState(false);
  return (
    <Page
      title="Stock opname"
      action={canEdit && <Button onClick={() => setOpen(true)}>Mulai opname</Button>}
    >
      <Loaded query={query}>
        {(rows) => (
          <Table
            rows={rows}
            to={(r) => `/opname/${r.id}`}
            empty="Belum pernah ada opname. Mulai satu untuk mencocokkan aset di lapangan dengan daftar."
            columns={[
              { head: 'Nama', cell: (r) => r.name, phone: 'title' },
              { head: 'Nomor', cell: (r) => code('SO', r.number) },
              { head: 'Tempat', cell: place },
              { head: 'Mulai', cell: (r) => day(r.startedAt) },
              {
                head: 'Dipindai',
                cell: (r) => `${total(r) - r.pending - r.missing} dari ${total(r)}`,
                right: true,
              },
              {
                head: 'Status',
                cell: (r) => (
                  <Badge tone={r.status === 'open' ? 'busy' : 'idle'}>
                    {auditStatusLabel[r.status]}
                  </Badge>
                ),
                phone: 'end',
              },
            ]}
          />
        )}
      </Loaded>
      {open && <StartDialog onClose={() => setOpen(false)} />}
    </Page>
  );
}

function StartDialog({ onClose }: { onClose: () => void }) {
  const master = useMaster();
  const navigate = useNavigate();
  const send = useSend((r) => void navigate(`/opname/${r.id}`));
  return (
    <Dialog open onClose={onClose} title="Mulai stock opname">
      <Loaded query={master}>
        {(m) => (
          <Form
            onSubmit={(body) => send.mutate({ path: '/audits', body })}
            error={send.error}
            busy={send.isPending}
            submit="Mulai opname"
            onCancel={onClose}
          >
            <p>
              Daftar aset yang harus ditemukan diambil dari register saat ini. Kosongkan lokasi
              untuk memeriksa seluruh site.
            </p>
            <Input
              label="Nama opname"
              name="name"
              required
              maxLength={120}
              placeholder="Contoh: Opname akhir tahun"
            />
            <PlaceFields master={m} />
          </Form>
        )}
      </Loaded>
    </Dialog>
  );
}

interface ScanResult {
  tag: string;
  name: string;
  result: AuditResult;
  assetStatus: AssetStatus;
  repeat: boolean;
}

export function AuditPage() {
  const { id = '' } = useParams();
  const query = useGet<AuditDetail>(`/audits/${id}`);
  const canEdit = useCan('staff');
  const [closing, setClosing] = useState(false);
  const [show, setShow] = useState<AuditResult | 'all'>('all');
  const a = query.data;
  return (
    <Page
      title={a?.name ?? 'Stock opname'}
      back={['/opname', 'daftar opname']}
      action={
        canEdit &&
        a?.status === 'open' && (
          <Button look="plain" onClick={() => setClosing(true)}>
            Tutup opname
          </Button>
        )
      }
    >
      <Loaded query={query}>
        {(x) => {
          const n = total(x);
          const scanned = n - x.pending - x.missing;
          const counts = (
            ['pending', 'missing', 'misplaced', 'unexpected', 'found'] as const
          ).filter((r) => x[r] > 0);
          const rows = x.items.filter((i) => show === 'all' || i.result === show);
          return (
            <div className="space-y-8">
              <div>
                <p className="mb-3 text-soft">
                  {code('SO', x.number)}, {place(x)}. Dimulai {time(x.startedAt)}
                  {x.startedBy && ` oleh ${x.startedBy}`}
                  {x.closedAt && `, ditutup ${time(x.closedAt)}`}.
                </p>
                <p className="mb-2 text-2xl font-semibold">
                  {scanned} dari {n} aset ditemukan
                </p>
                <progress
                  value={scanned}
                  max={n || 1}
                  aria-label="Kemajuan opname"
                  className="h-3 w-full max-w-xl overflow-hidden rounded-sm accent-paddy [&::-moz-progress-bar]:bg-paddy [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-paddy"
                />
              </div>
              {canEdit && x.status === 'open' && <ScanPanel audit={x} />}
              <section>
                <Tabs
                  label="Saring hasil"
                  value={counts.includes(show as never) ? show : 'all'}
                  onChange={setShow}
                  options={[
                    ['all', `Semua (${x.items.length})`],
                    ...counts.map((r): [AuditResult, string] => [
                      r,
                      `${auditResultLabel[r]} (${x[r]})`,
                    ]),
                  ]}
                />
                <Table
                  rows={rows.length ? rows : x.items}
                  to={(r) => `/aset/${r.assetId}`}
                  empty="Tidak ada aset di daftar ini."
                  columns={[
                    { head: 'Kode', cell: (r) => <Tag>{r.tag}</Tag>, phone: 'title' },
                    { head: 'Nama', cell: (r) => r.name, phone: 'title', size: 'wide' },
                    { head: 'Hasil', cell: (r) => <ResultBadge result={r.result} />, phone: 'end' },
                    { head: 'Lokasi menurut data', cell: (r) => r.expectedLocation },
                    {
                      head: 'Ditemukan di',
                      cell: (r) =>
                        r.foundLocation &&
                        (r.foundLocation === r.expectedLocation
                          ? 'Lokasi yang sama'
                          : r.foundLocation),
                    },
                    { head: 'Pemegang', cell: (r) => r.employee },
                    {
                      head: 'Dipindai',
                      cell: (r) => time(r.scannedAt),
                      phone: 'hide',
                      size: 'extra',
                    },
                  ]}
                />
              </section>
              {closing && <CloseDialog audit={x} onClose={() => setClosing(false)} />}
            </div>
          );
        }}
      </Loaded>
    </Page>
  );
}

function ScanPanel({ audit }: { audit: AuditDetail }) {
  const master = useMaster();
  const [where, setWhere] = useState(audit.locationId ?? '');
  const send = useSend<ScanResult>();
  const scan = (tag: string) =>
    send.mutate({ path: `/audits/${audit.id}/scan`, body: { tag, locationId: where } });
  const r = send.data;
  return (
    <section className="grid gap-6 rounded-xl border border-line bg-white p-4 md:grid-cols-2 md:p-6">
      <div className="space-y-5">
        <label className="block max-w-sm">
          <span className="mb-1.5 block font-medium">Anda sedang di lokasi</span>
          <select value={where} onChange={(e) => setWhere(e.target.value)} className={inputClass}>
            <option value="">Tidak dicatat</option>
            {master.data?.locations
              .filter((l) => l.siteId === audit.siteId && l.isActive)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
          </select>
        </label>
        <Scanner onScan={scan} busy={send.isPending} />
      </div>
      <div aria-live="polite" className="md:border-l md:border-line md:pl-6">
        <p className="mb-2 text-sm text-soft">Pindaian terakhir</p>
        {send.error ? (
          <Problem error={send.error} />
        ) : !r ? (
          <p>Belum ada. Pilih lokasi, lalu pindai label satu per satu.</p>
        ) : (
          <div className="space-y-2">
            <Tag big>{r.tag}</Tag>
            <p className="text-lg font-semibold">{r.name}</p>
            <ResultBadge result={r.result} />
            {r.repeat && <p className="text-soft">Sudah pernah dipindai, hasilnya diperbarui.</p>}
            {r.result === 'unexpected' && (
              <p>Aset ini tidak ada di daftar yang harus ditemukan di sini.</p>
            )}
            {(r.assetStatus === 'lost' || r.assetStatus === 'retired') && (
              <p className="text-stop">
                Tercatat {assetStatusLabel[r.assetStatus].toLowerCase()}. Perbarui statusnya di
                halaman aset.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function CloseDialog({ audit, onClose }: { audit: AuditDetail; onClose: () => void }) {
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title="Tutup opname">
      <Form
        onSubmit={(body) => send.mutate({ path: `/audits/${audit.id}/close`, body })}
        error={send.error}
        busy={send.isPending}
        submit="Tutup opname"
        onCancel={onClose}
      >
        <p>
          {audit.pending > 0 ? (
            <>
              <b>{audit.pending} aset belum dipindai</b> dan akan dicatat tidak ditemukan. Status
              asetnya tidak berubah; nyatakan hilang satu per satu setelah ditelusuri.
            </>
          ) : (
            'Semua aset di daftar sudah dipindai.'
          )}{' '}
          Opname yang sudah ditutup tidak bisa dibuka lagi.
        </p>
        <Check
          label="Perbarui lokasi aset sesuai tempat ditemukannya"
          name="applyLocations"
          defaultChecked
        />
      </Form>
    </Dialog>
  );
}
