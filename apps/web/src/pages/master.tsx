import { useState, type ReactNode } from 'react';
import { useSend } from '../api';
import type { Category, Location, Master, Site, Vendor } from '../types';
import {
  Badge,
  Button,
  Check,
  Dialog,
  Form,
  Input,
  Loaded,
  Page,
  Select,
  Table,
  Tabs,
  Tag,
  useCan,
  type Column,
} from '../ui';
import { useMaster } from './fields';

type Kind = 'sites' | 'locations' | 'categories' | 'vendors';
type Row = Site | Location | Category | Vendor;
const info: Record<Kind, { tab: string; one: string; about: string; empty: string }> = {
  sites: {
    tab: 'Site',
    one: 'site',
    about: 'Kantor, pabrik, atau gudang tempat aset berada.',
    empty: 'Belum ada site.',
  },
  locations: {
    tab: 'Lokasi',
    one: 'lokasi',
    about: 'Ruangan atau area di dalam satu site.',
    empty: 'Belum ada lokasi.',
  },
  categories: {
    tab: 'Kategori',
    one: 'kategori',
    about: 'Awalan kategori menjadi bagian depan kode aset dan tidak bisa diubah setelah dipakai.',
    empty: 'Belum ada kategori.',
  },
  vendors: {
    tab: 'Vendor',
    one: 'vendor',
    about: 'Tempat membeli aset, memperbaiki, atau berlangganan lisensi.',
    empty: 'Belum ada vendor.',
  },
};

export function MasterPage() {
  const query = useMaster();
  const [kind, setKind] = useState<Kind>('sites');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const canStaff = useCan('staff');
  const canAdmin = useCan('admin');
  const canEdit = kind === 'vendors' ? canStaff : canAdmin;
  const { one, about, empty } = info[kind];
  const blocked = kind === 'locations' && !query.data?.sites.length;
  return (
    <Page
      title="Data master"
      action={
        canEdit && !blocked && <Button onClick={() => setEditing('new')}>Tambah {one}</Button>
      }
    >
      <Tabs
        label="Jenis data"
        value={kind}
        onChange={setKind}
        options={Object.entries(info).map(([k, v]) => [k as Kind, v.tab])}
      />
      <p className="mb-4 text-soft">
        {about}
        {canStaff && !canEdit && ' Hanya admin yang bisa mengubahnya.'}
      </p>
      <Loaded query={query}>
        {(m) => (
          <>
            <Table<Row>
              rows={m[kind]}
              empty={blocked ? 'Tambah site dulu, baru lokasinya.' : empty}
              columns={[
                {
                  head: 'Nama',
                  cell: (r) => (
                    <span className="font-semibold">
                      {r.name}
                      {!r.isActive && (
                        <>
                          {' '}
                          <Badge tone="idle">Tidak aktif</Badge>
                        </>
                      )}
                    </span>
                  ),
                  phone: 'title',
                },
                ...extra(kind, m),
                ...(canEdit
                  ? [
                      {
                        head: 'Tindakan',
                        cell: (r: Row) => (
                          <Button
                            look="plain"
                            aria-label={`Ubah ${r.name}`}
                            onClick={() => setEditing(r)}
                          >
                            Ubah
                          </Button>
                        ),
                        right: true,
                        phone: 'end' as const,
                      },
                    ]
                  : []),
              ]}
            />
            {editing && (
              <Editor
                kind={kind}
                row={editing === 'new' ? undefined : editing}
                master={m}
                onClose={() => setEditing(null)}
              />
            )}
          </>
        )}
      </Loaded>
    </Page>
  );
}

function extra(kind: Kind, m: Master): Column<Row>[] {
  if (kind === 'sites')
    return [
      { head: 'Kode', cell: (r) => (r as Site).code },
      { head: 'Alamat', cell: (r) => (r as Site).address },
    ];
  if (kind === 'locations')
    return [
      { head: 'Site', cell: (r) => m.sites.find((s) => s.id === (r as Location).siteId)?.name },
    ];
  if (kind === 'categories')
    return [{ head: 'Contoh kode', cell: (r) => <Tag>{`${(r as Category).prefix}-0001`}</Tag> }];
  return [
    { head: 'Kontak', cell: (r) => (r as Vendor).contact },
    { head: 'Telepon', cell: (r) => (r as Vendor).phone },
    { head: 'Email', cell: (r) => (r as Vendor).email },
  ];
}

function Editor({
  kind,
  row,
  master,
  onClose,
}: {
  kind: Kind;
  row: Row | undefined;
  master: Master;
  onClose: () => void;
}) {
  const send = useSend(onClose);
  const r = row as (Partial<Site & Location & Category & Vendor> & { id: string }) | undefined;
  const more: Record<Kind, ReactNode> = {
    sites: (
      <>
        <Input
          label="Kode"
          name="code"
          required
          maxLength={12}
          pattern="[A-Za-z0-9\-]{2,12}"
          defaultValue={r?.code}
          placeholder="Contoh: BPR1"
          hint="2 sampai 12 huruf, angka, atau tanda hubung."
        />
        <Input label="Alamat" name="address" maxLength={300} defaultValue={r?.address ?? ''} />
      </>
    ),
    locations: r ? null : (
      <Select
        label="Site"
        name="siteId"
        required
        defaultValue=""
        blank="Pilih site"
        options={master.sites.filter((s) => s.isActive).map((s) => [s.id, s.name])}
      />
    ),
    categories:
      r && r.nextNumber! > 1 ? null : (
        <Input
          label="Awalan kode"
          name="prefix"
          required
          maxLength={5}
          pattern="[A-Za-z]{2,5}"
          defaultValue={r?.prefix}
          placeholder="Contoh: LPT"
          hint="2 sampai 5 huruf. Aset pertama akan berkode LPT-0001."
        />
      ),
    vendors: (
      <>
        <Input label="Nama kontak" name="contact" maxLength={200} defaultValue={r?.contact ?? ''} />
        <Input
          label="Telepon"
          name="phone"
          type="tel"
          maxLength={40}
          defaultValue={r?.phone ?? ''}
        />
        <Input
          label="Email"
          name="email"
          type="email"
          maxLength={200}
          defaultValue={r?.email ?? ''}
        />
      </>
    ),
  };
  return (
    <Dialog open onClose={onClose} title={`${r ? 'Ubah' : 'Tambah'} ${info[kind].one}`}>
      <Form
        onSubmit={(v) =>
          send.mutate(
            r
              ? {
                  path: `/${kind}/${r.id}`,
                  method: 'PUT',
                  body: { siteId: r.siteId, prefix: r.prefix, ...v },
                }
              : { path: `/${kind}`, body: { ...v, isActive: true } },
          )
        }
        error={send.error}
        busy={send.isPending}
        submit={`Simpan ${info[kind].one}`}
        onCancel={onClose}
      >
        <Input label="Nama" name="name" required maxLength={120} defaultValue={r?.name} />
        {more[kind]}
        {r && <Check label="Masih digunakan" name="isActive" defaultChecked={r.isActive ?? true} />}
      </Form>
    </Dialog>
  );
}
