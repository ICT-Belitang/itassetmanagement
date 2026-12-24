import { movementTypeLabel, type MovementType } from '@itam/shared';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useGet, useSend } from '../api';
import { time } from '../format';
import type { Consumable, ConsumableDetail } from '../types';
import {
  Badge,
  Button,
  Check,
  Columns,
  Dialog,
  Form,
  Input,
  Loaded,
  NumberInput,
  Page,
  Select,
  Table,
  useCan,
} from '../ui';
import { EmployeeField, useMaster } from './fields';

const Level = ({ c }: { c: Consumable }) =>
  !c.isActive ? (
    <Badge tone="idle">Tidak aktif</Badge>
  ) : c.stock === 0 ? (
    <Badge tone="stop">Habis</Badge>
  ) : c.stock <= c.minStock ? (
    <Badge tone="busy">Menipis</Badge>
  ) : (
    <Badge tone="good">Cukup</Badge>
  );

export function ConsumablesPage() {
  const query = useGet<Consumable[]>('/consumables');
  const canEdit = useCan('staff');
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Barang habis pakai"
      action={canEdit && <Button onClick={() => setAdding(true)}>Tambah barang</Button>}
    >
      <Loaded query={query}>
        {(rows) => (
          <Table
            rows={rows}
            to={(r) => `/barang/${r.id}`}
            empty="Belum ada barang. Tambahkan toner, kabel, tetikus, dan sejenisnya di sini."
            columns={[
              { head: 'Nama', cell: (r) => r.name, phone: 'title' },
              { head: 'Site', cell: (r) => r.site },
              { head: 'Stok', cell: (r) => `${r.stock} ${r.unit}`, right: true, phone: 'end' },
              {
                head: 'Minimum',
                cell: (r) => (
                  <>
                    <span className="md:hidden">Minimum </span>
                    {r.minStock}
                  </>
                ),
                right: true,
              },
              { head: 'Keadaan', cell: (r) => <Level c={r} />, phone: 'end' },
            ]}
          />
        )}
      </Loaded>
      {adding && (
        <ItemForm
          onClose={() => setAdding(false)}
          onSaved={(id) => void navigate(`/barang/${id}`)}
        />
      )}
    </Page>
  );
}

function ItemForm({
  item,
  onClose,
  onSaved,
}: {
  item?: Consumable;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const master = useMaster();
  const send = useSend((r) => onSaved(r.id));
  return (
    <Dialog open onClose={onClose} title={item ? 'Ubah barang' : 'Tambah barang'}>
      <Loaded query={master}>
        {(m) => (
          <Form
            onSubmit={(v) =>
              send.mutate(
                item
                  ? {
                      path: `/consumables/${item.id}`,
                      method: 'PUT',
                      body: { ...v, siteId: item.siteId },
                    }
                  : { path: '/consumables', body: { ...v, isActive: true } },
              )
            }
            error={send.error}
            busy={send.isPending}
            submit="Simpan barang"
            onCancel={onClose}
          >
            <Input
              label="Nama"
              name="name"
              required
              maxLength={120}
              defaultValue={item?.name}
              placeholder="Contoh: Toner HP 107A"
            />
            <Columns>
              <Input
                label="Satuan"
                name="unit"
                required
                maxLength={20}
                defaultValue={item?.unit ?? 'pcs'}
              />
              <NumberInput
                label="Stok minimum"
                name="minStock"
                required
                defaultValue={item?.minStock ?? 0}
                hint="Beranda mengingatkan bila stok sampai di angka ini."
              />
              {!item && (
                <Select
                  label="Site"
                  name="siteId"
                  required
                  defaultValue=""
                  blank="Pilih site"
                  options={m.sites.filter((s) => s.isActive).map((s) => [s.id, s.name])}
                />
              )}
            </Columns>
            {!item && <p className="text-soft">Stok awal diisi setelah ini, lewat Barang masuk.</p>}
            {item && (
              <Check label="Masih digunakan" name="isActive" defaultChecked={item.isActive} />
            )}
          </Form>
        )}
      </Loaded>
    </Dialog>
  );
}

export function ConsumablePage() {
  const { id = '' } = useParams();
  const query = useGet<ConsumableDetail>(`/consumables/${id}`);
  const canEdit = useCan('staff');
  const [dialog, setDialog] = useState<MovementType | 'edit' | null>(null);
  const c = query.data;
  const close = () => setDialog(null);
  return (
    <Page
      title={c?.name ?? 'Barang'}
      back={['/barang', 'daftar barang']}
      action={
        canEdit &&
        c && (
          <>
            {c.stock > 0 && <Button onClick={() => setDialog('out')}>Barang keluar</Button>}
            <Button look={c.stock > 0 ? 'plain' : 'main'} onClick={() => setDialog('in')}>
              Barang masuk
            </Button>
            <Button look="plain" onClick={() => setDialog('count')}>
              Koreksi hitung
            </Button>
            <Button look="plain" onClick={() => setDialog('edit')}>
              Ubah data
            </Button>
          </>
        )
      }
    >
      <Loaded query={query}>
        {(x) => (
          <div className="space-y-8">
            <div>
              <p className="flex flex-wrap items-center gap-3 text-3xl font-semibold">
                {x.stock} {x.unit} <Level c={x} />
              </p>
              <p className="mt-1 text-soft">
                {x.site}, stok minimum {x.minStock} {x.unit}
              </p>
            </div>
            <section>
              <h2 className="mb-3 text-lg font-semibold">Pergerakan stok</h2>
              <Table
                rows={x.movements}
                empty="Belum ada pergerakan. Catat stok awal lewat Barang masuk."
                columns={[
                  { head: 'Waktu', cell: (r) => time(r.at) },
                  { head: 'Jenis', cell: (r) => movementTypeLabel[r.type], phone: 'title' },
                  {
                    head: 'Jumlah',
                    cell: (r) => (r.delta > 0 ? `+${r.delta}` : r.delta),
                    right: true,
                    phone: 'end',
                  },
                  {
                    head: 'Sisa',
                    cell: (r) => (
                      <>
                        <span className="md:hidden">Sisa </span>
                        {r.balance}
                      </>
                    ),
                    right: true,
                  },
                  { head: 'Penerima', cell: (r) => r.employee },
                  { head: 'Catatan', cell: (r) => r.note },
                  { head: 'Petugas', cell: (r) => r.actor, phone: 'hide' },
                ]}
              />
            </section>
            {dialog === 'edit' && <ItemForm item={x} onClose={close} onSaved={close} />}
            {dialog && dialog !== 'edit' && <MoveDialog item={x} type={dialog} onClose={close} />}
          </div>
        )}
      </Loaded>
    </Page>
  );
}

const moveTitle = { in: 'Barang masuk', out: 'Barang keluar', count: 'Koreksi hitung' } as const;
function MoveDialog({
  item,
  type,
  onClose,
}: {
  item: Consumable;
  type: MovementType;
  onClose: () => void;
}) {
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title={`${moveTitle[type]}: ${item.name}`}>
      <Form
        onSubmit={(v) =>
          send.mutate({ path: `/consumables/${item.id}/movements`, body: { ...v, type } })
        }
        error={send.error}
        busy={send.isPending}
        submit="Catat"
        onCancel={onClose}
      >
        <p>
          Stok tercatat saat ini {item.stock} {item.unit}.
        </p>
        <NumberInput
          label={type === 'count' ? `Hasil hitung fisik (${item.unit})` : `Jumlah (${item.unit})`}
          name="quantity"
          required
        />
        {type === 'out' && <EmployeeField label="Penerima" />}
        <Input
          label={type === 'count' ? 'Alasan koreksi' : 'Catatan'}
          name="note"
          required={type === 'count'}
          {...(type === 'count' && { minLength: 3 })}
          maxLength={500}
        />
      </Form>
    </Dialog>
  );
}
