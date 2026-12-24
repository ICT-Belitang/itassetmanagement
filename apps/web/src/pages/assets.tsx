import { ASSET_STATUS, assetStatusLabel, conditionLabel, eventTypeLabel } from '@itam/shared';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useGet, useSend } from '../api';
import { code, day, rupiah, time } from '../format';
import type { Asset, AssetRow, Employee } from '../types';
import {
  Badge,
  Button,
  buttonClass,
  Dialog,
  Facts,
  Form,
  inputClass,
  Input,
  labels,
  LinkButton,
  Loaded,
  Page,
  Panel,
  Select,
  StatusBadge,
  Table,
  Tag,
  TextArea,
  textLink,
  TicketBadge,
  useCan,
} from '../ui';
import { EmployeeField, PlaceFields, useMaster } from './fields';

const PAGE = 50;
export const publicUrl =
  (import.meta.env.VITE_PUBLIC_URL as string | undefined) || window.location.origin;

export function AssetsPage() {
  const [params, setParams] = useSearchParams();
  const master = useMaster();
  const canEdit = useCan('staff');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  const page = Number(params.get('page')) || 1;
  const employeeId = params.get('employeeId');
  const people = useGet<Employee[]>('/employees', !!employeeId);
  const query = useGet<{ rows: AssetRow[]; total: number }>(`/assets?${params}&pageSize=${PAGE}`);

  const set = (key: string, value: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: key !== 'page' },
    );
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => set('q', text.trim()), 300);
    return () => clearTimeout(timer);
  });

  const filter = (key: string, label: string, options: [string, string][]) => (
    <label className="block min-w-0 last:col-span-2 md:last:col-span-1">
      <span className="mb-1 block text-sm text-soft">{label}</span>
      <select
        value={params.get(key) ?? ''}
        onChange={(e) => set(key, e.target.value)}
        className={inputClass}
      >
        <option value="">Semua</option>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  const filtered = ['q', 'status', 'categoryId', 'siteId', 'employeeId'].some((k) => params.get(k));
  return (
    <Page title="Aset" action={canEdit && <LinkButton to="/aset/baru">Daftarkan aset</LinkButton>}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <label className="col-span-2 block min-w-0 md:col-span-1">
          <span className="mb-1 block text-sm text-soft">Cari</span>
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Kode, nama, nomor seri, pemegang"
            className={inputClass}
          />
        </label>
        {filter(
          'status',
          'Status',
          ASSET_STATUS.map((s) => [s, assetStatusLabel[s]]),
        )}
        {filter('categoryId', 'Kategori', master.data?.categories.map((c) => [c.id, c.name]) ?? [])}
        {filter('siteId', 'Site', master.data?.sites.map((s) => [s.id, s.name]) ?? [])}
      </div>
      {employeeId && (
        <p className="mb-4">
          Aset yang dipegang <b>{people.data?.find((e) => e.id === employeeId)?.name}</b>.{' '}
          <button type="button" className={textLink} onClick={() => set('employeeId', '')}>
            Tampilkan semua pemegang
          </button>
        </p>
      )}
      <Loaded query={query}>
        {({ rows, total }) => (
          <>
            <div className="mb-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-soft" role="status">
                {total} aset
              </p>
              {selected.size > 0 && (
                <>
                  <Link
                    to={`/label?ids=${[...selected].join(',')}`}
                    className={buttonClass('plain')}
                  >
                    Cetak {selected.size} label
                  </Link>
                  <button type="button" onClick={() => setSelected(new Set())} className={textLink}>
                    Batal pilih
                  </button>
                </>
              )}
            </div>
            <Table
              rows={rows}
              to={(r) => `/aset/${r.id}`}
              selected={selected}
              onSelect={(ids, on) =>
                setSelected((old) => {
                  const next = new Set(old);
                  for (const id of ids)
                    if (on) next.add(id);
                    else next.delete(id);
                  return next;
                })
              }
              empty={
                filtered
                  ? 'Tidak ada aset yang cocok dengan pencarian atau saringan ini.'
                  : canEdit
                    ? 'Belum ada aset. Daftarkan yang pertama lewat tombol di atas.'
                    : 'Belum ada aset terdaftar.'
              }
              columns={[
                { head: 'Kode', cell: (r) => <Tag>{r.tag}</Tag>, phone: 'title' },
                {
                  head: 'Nama',
                  size: 'wide',
                  cell: (r) => (
                    <>
                      {r.name}
                      <span className="hidden text-sm font-normal text-soft md:block">
                        {[r.brand, r.model].filter(Boolean).join(' ')}
                      </span>
                    </>
                  ),
                  phone: 'title',
                },
                { head: 'Status', cell: (r) => <StatusBadge status={r.status} />, phone: 'end' },
                { head: 'Pemegang', cell: (r) => r.employee },
                {
                  head: 'Tempat',
                  cell: (r) => [r.siteName, r.location].filter(Boolean).join(', '),
                },
                { head: 'Nomor seri', cell: (r) => r.serialNumber, phone: 'hide', size: 'extra' },
              ]}
            />
            {total > PAGE && (
              <nav
                aria-label="Halaman daftar"
                className="mt-4 flex items-center justify-center gap-4"
              >
                <Button
                  look="plain"
                  disabled={page <= 1}
                  onClick={() => set('page', String(page - 1))}
                >
                  Sebelumnya
                </Button>
                <span>
                  Halaman {page} dari {Math.ceil(total / PAGE)}
                </span>
                <Button
                  look="plain"
                  disabled={page * PAGE >= total}
                  onClick={() => set('page', String(page + 1))}
                >
                  Berikutnya
                </Button>
              </nav>
            )}
          </>
        )}
      </Loaded>
    </Page>
  );
}

/** Tujuan alamat di label QR. */
export function AssetTagPage() {
  const { tag = '' } = useParams();
  const query = useGet<{ id: string }>(`/assets/by-tag/${encodeURIComponent(tag)}`);
  if (query.data) return <Navigate to={`/aset/${query.data.id}`} replace />;
  return (
    <Page title={`Label ${tag}`} back={['/aset', 'daftar aset']}>
      <Loaded query={query}>{() => null}</Loaded>
    </Page>
  );
}

type Act = 'checkout' | 'checkin' | 'ticket' | 'lost' | 'recovered' | 'retired';

export function AssetPage() {
  const { id = '' } = useParams();
  const query = useGet<Asset>(`/assets/${id}`);
  const canEdit = useCan('staff');
  const [act, setAct] = useState<Act | null>(null);
  const a = query.data;
  const open = a?.tickets.find((t) => t.status !== 'done' && t.status !== 'cancelled');
  return (
    <Page
      title={a ? `${a.tag} ${a.name}` : 'Aset'}
      heading={
        a && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Tag big>{a.tag}</Tag>
            {a.name}
          </span>
        )
      }
      back={['/aset', 'daftar aset']}
      action={
        a && (
          <>
            {canEdit && a.status === 'available' && (
              <Button onClick={() => setAct('checkout')}>Serahkan</Button>
            )}
            {canEdit && a.employeeId && (
              <Button onClick={() => setAct('checkin')}>Terima kembali</Button>
            )}
            {canEdit && a.status === 'lost' && (
              <Button onClick={() => setAct('recovered')}>Ditemukan kembali</Button>
            )}
            {open && (
              <LinkButton to={`/perbaikan/${open.id}`} look="plain">
                Buka tiket {code('PB', open.number)}
              </LinkButton>
            )}
            {canEdit && (a.status === 'available' || a.status === 'assigned') && (
              <Button look="plain" onClick={() => setAct('ticket')}>
                Laporkan kerusakan
              </Button>
            )}
            <LinkButton to={`/label?ids=${a.id}`} look="plain">
              Cetak label
            </LinkButton>
            {canEdit && a.status !== 'retired' && (
              <LinkButton to={`/aset/${a.id}/ubah`} look="plain">
                Ubah data
              </LinkButton>
            )}
          </>
        )
      }
    >
      <Loaded query={query}>
        {(x) => (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <StatusBadge status={x.status} />
              <Badge
                tone={x.condition === 'good' ? 'good' : x.condition === 'fair' ? 'busy' : 'stop'}
              >
                Kondisi {conditionLabel[x.condition].toLowerCase()}
              </Badge>
              <p>
                {x.employee ? (
                  <>
                    Dipegang{' '}
                    <Link to={`/aset?employeeId=${x.employeeId}`} className={textLink}>
                      {x.employee}
                    </Link>
                  </>
                ) : (
                  'Tidak dipegang siapa pun'
                )}
                {x.assignment && (
                  <>
                    {' '}
                    sejak {day(x.assignment.checkedOutAt)}
                    {x.assignment.dueDate && `, harus kembali ${day(x.assignment.dueDate)}`}
                  </>
                )}
              </p>
            </div>
            <Panel title="Data aset">
              <Facts
                items={[
                  ['Kategori', x.category],
                  ['Merek', x.brand],
                  ['Model', x.model],
                  ['Nomor seri', x.serialNumber],
                  ['Site', x.siteName],
                  ['Lokasi', x.location],
                  ['Vendor', x.vendor],
                  ['Tanggal beli', day(x.purchaseDate)],
                  ['Harga beli', rupiah(x.purchasePrice)],
                  ['Nomor PO', x.poNumber],
                  ['Garansi sampai', day(x.warrantyUntil)],
                  ['Terakhir diopname', time(x.lastAuditedAt) ?? 'Belum pernah'],
                ]}
              />
              {x.notes && (
                <p className="mt-5 border-t border-line pt-4 whitespace-pre-line">{x.notes}</p>
              )}
            </Panel>
            {(x.tickets.length > 0 || x.licenses.length > 0) && (
              <div className="grid gap-6 md:grid-cols-2">
                {x.tickets.length > 0 && (
                  <Panel title="Perbaikan">
                    <ul className="divide-y divide-line">
                      {x.tickets.map((t) => (
                        <li
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                        >
                          <span>
                            <Link to={`/perbaikan/${t.id}`} className={textLink}>
                              {t.title}
                            </Link>
                            <span className="block text-sm text-soft">
                              {[day(t.openedAt), rupiah(t.cost)].filter(Boolean).join(', ')}
                            </span>
                          </span>
                          <TicketBadge status={t.status} />
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
                {x.licenses.length > 0 && (
                  <Panel title="Lisensi terpasang">
                    <ul className="space-y-2">
                      {x.licenses.map((l) => (
                        <li key={l.id}>
                          <Link to={`/lisensi/${l.id}`} className={textLink}>
                            {l.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </div>
            )}
            <section>
              <h2 className="mb-3 text-lg font-semibold">Riwayat</h2>
              <ol className="space-y-4">
                {x.events.map((e) => (
                  <li key={e.id} className="grid gap-x-6 md:grid-cols-[11rem_1fr]">
                    <p className="text-sm leading-6 text-soft">{time(e.at)}</p>
                    <div>
                      <p>
                        <b className="font-semibold">{eventTypeLabel[e.type]}</b>
                        {e.actor && <span className="text-soft"> oleh {e.actor}</span>}
                      </p>
                      {e.summary && <p className="break-words">{e.summary}</p>}
                      {e.changes && (
                        <ul className="text-soft">
                          {Object.entries(e.changes).map(([k, [from, to]]) => (
                            <li key={k} className="break-words">
                              {k}: {from ?? 'kosong'} menjadi{' '}
                              <span className="text-ink">{to ?? 'kosong'}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            {canEdit &&
              (x.status === 'available' || x.status === 'assigned' || x.status === 'lost') && (
                <div className="flex flex-wrap gap-2 border-t border-line pt-6">
                  {x.status !== 'lost' && (
                    <Button look="stop" onClick={() => setAct('lost')}>
                      Nyatakan hilang
                    </Button>
                  )}
                  {x.status !== 'assigned' && (
                    <Button look="stop" onClick={() => setAct('retired')}>
                      Hapuskan aset
                    </Button>
                  )}
                </div>
              )}
            <ActionDialog key={act} asset={x} act={act} onClose={() => setAct(null)} />
          </div>
        )}
      </Loaded>
    </Page>
  );
}

const dispositions = {
  lost: [
    'Nyatakan hilang',
    'Aset dilepas dari pemegangnya. Nama pemegang terakhir tetap ada di riwayat.',
    'Kronologi',
  ],
  recovered: ['Ditemukan kembali', 'Aset kembali berstatus Tersedia.', 'Ditemukan di mana'],
  retired: [
    'Hapuskan aset',
    'Aset tidak bisa dipakai atau diubah lagi, dan lisensinya dilepas. Riwayatnya tetap tersimpan. Ini tidak bisa dibatalkan.',
    'Alasan penghapusan',
  ],
} as const;

function ActionDialog({
  asset: a,
  act,
  onClose,
}: {
  asset: Asset;
  act: Act | null;
  onClose: () => void;
}) {
  const master = useMaster();
  const navigate = useNavigate();
  const send = useSend((r) => {
    if (act === 'ticket') void navigate(`/perbaikan/${r.id}`);
    else onClose();
  });
  if (!act || !master.data) return null;
  const form = { error: send.error, busy: send.isPending, onCancel: onClose };
  const post = (path: string) => (body: object) =>
    send.mutate({ path: `/assets/${a.id}/${path}`, body });
  const place = <PlaceFields master={master.data} siteId={a.siteId} locationId={a.locationId} />;
  const condition = (
    <Select
      label="Kondisi"
      name="condition"
      required
      defaultValue={a.condition}
      options={labels(conditionLabel)}
    />
  );

  if (act === 'checkout')
    return (
      <Dialog open onClose={onClose} title={`Serahkan ${a.tag}`}>
        <Form {...form} submit="Serahkan aset" onSubmit={post('checkout')}>
          <EmployeeField required label="Diserahkan kepada" />
          {place}
          {condition}
          <Input
            label="Harus kembali tanggal"
            name="dueDate"
            type="date"
            hint="Isi untuk pinjaman sementara."
          />
          <Input label="Catatan" name="note" maxLength={500} />
        </Form>
      </Dialog>
    );
  if (act === 'checkin')
    return (
      <Dialog open onClose={onClose} title={`Terima kembali ${a.tag}`}>
        <Form {...form} submit="Terima aset" onSubmit={post('checkin')}>
          <p>
            Dikembalikan oleh <b>{a.employee}</b>. Aset disimpan di:
          </p>
          {place}
          {condition}
          <Input
            label="Catatan"
            name="note"
            maxLength={500}
            hint="Misalnya kelengkapan yang kurang."
          />
        </Form>
      </Dialog>
    );
  if (act === 'ticket')
    return (
      <Dialog open onClose={onClose} title={`Laporkan kerusakan ${a.tag}`}>
        <Form
          {...form}
          submit="Buat tiket perbaikan"
          onSubmit={(v) => send.mutate({ path: '/tickets', body: { ...v, assetId: a.id } })}
        >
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
  const [title, text, label] = dispositions[act];
  return (
    <Dialog open onClose={onClose} title={`${title}: ${a.tag}`}>
      <Form {...form} submit={title} onSubmit={(v) => post('disposition')({ ...v, action: act })}>
        <p>{text}</p>
        <TextArea label={label} name="note" required minLength={3} maxLength={500} />
      </Form>
    </Dialog>
  );
}
