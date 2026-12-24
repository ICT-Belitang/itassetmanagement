import { conditionLabel } from '@itam/shared';
import { useNavigate, useParams } from 'react-router';
import { useGet, useSend } from '../api';
import type { Asset, Master } from '../types';
import {
  Columns,
  Form,
  Input,
  labels,
  LinkButton,
  Loaded,
  NumberInput,
  Page,
  Select,
  TextArea,
  useCan,
  type Values,
} from '../ui';
import { PlaceFields, useMaster, VendorField } from './fields';

function Fields({ master, asset: a }: { master: Master; asset?: Asset }) {
  return (
    <>
      <Columns>
        <Input
          label="Nama aset"
          name="name"
          required
          maxLength={120}
          defaultValue={a?.name}
          placeholder="Contoh: Laptop admin gudang"
        />
        {a ? (
          <div>
            <p className="mb-1.5 font-medium">Kategori</p>
            <p className="flex min-h-11 items-center text-soft">
              {a.category}, tidak bisa diubah karena menentukan kode aset
            </p>
          </div>
        ) : (
          <Select
            label="Kategori"
            name="categoryId"
            required
            defaultValue=""
            blank="Pilih kategori"
            hint="Menentukan awalan kode aset."
            options={master.categories
              .filter((c) => c.isActive)
              .map((c) => [c.id, `${c.name} (${c.prefix})`])}
          />
        )}
        <Input label="Merek" name="brand" maxLength={120} defaultValue={a?.brand ?? ''} />
        <Input label="Model" name="model" maxLength={120} defaultValue={a?.model ?? ''} />
        <Input
          label="Nomor seri"
          name="serialNumber"
          maxLength={120}
          defaultValue={a?.serialNumber ?? ''}
        />
        <Select
          label="Kondisi"
          name="condition"
          required
          defaultValue={a?.condition ?? 'good'}
          options={labels(conditionLabel)}
        />
        <PlaceFields master={master} siteId={a?.siteId} locationId={a?.locationId} />
      </Columns>
      <h2 className="border-t border-line pt-6 text-lg font-semibold">Pembelian dan garansi</h2>
      <Columns>
        <VendorField vendors={master.vendors} value={a?.vendorId} />
        <Input label="Nomor PO" name="poNumber" maxLength={60} defaultValue={a?.poNumber ?? ''} />
        <Input
          label="Tanggal beli"
          name="purchaseDate"
          type="date"
          defaultValue={a?.purchaseDate ?? ''}
        />
        <NumberInput
          label="Harga beli (Rp)"
          name="purchasePrice"
          defaultValue={a?.purchasePrice ?? ''}
          hint="Angka saja, tanpa titik."
        />
        <Input
          label="Garansi sampai"
          name="warrantyUntil"
          type="date"
          defaultValue={a?.warrantyUntil ?? ''}
          hint="Beranda mengingatkan 60 hari sebelumnya."
        />
      </Columns>
      <TextArea label="Catatan" name="notes" maxLength={2000} defaultValue={a?.notes ?? ''} />
    </>
  );
}

export function AssetNewPage() {
  const master = useMaster();
  const navigate = useNavigate();
  const canEdit = useCan('staff');
  const isAdmin = useCan('admin');
  const send = useSend((r) => void navigate(`/aset/${r.id}`, { replace: true }));
  const save = (body: Values) => send.mutate({ path: '/assets', body });
  return (
    <Page title="Daftarkan aset" back={['/aset', 'daftar aset']}>
      <Loaded query={master}>
        {(m) =>
          !canEdit ? (
            <p>Hanya petugas IT yang bisa mendaftarkan aset.</p>
          ) : !m.sites.some((s) => s.isActive) ? (
            <div className="space-y-4">
              <p>
                Belum ada site. Setiap aset harus tercatat di satu site
                {isAdmin ? '.' : ', jadi minta admin menambahkannya dulu.'}
              </p>
              {isAdmin && <LinkButton to="/master">Tambah site</LinkButton>}
            </div>
          ) : (
            <div className="max-w-3xl">
              <Form
                onSubmit={save}
                error={send.error}
                busy={send.isPending}
                submit="Daftarkan aset"
                onCancel={() => void navigate('/aset')}
              >
                <Fields master={m} />
              </Form>
            </div>
          )
        }
      </Loaded>
    </Page>
  );
}

export function AssetEditPage() {
  const { id = '' } = useParams();
  const master = useMaster();
  const query = useGet<Asset>(`/assets/${id}`);
  const navigate = useNavigate();
  const send = useSend(() => void navigate(`/aset/${id}`, { replace: true }));
  return (
    <Page
      title={query.data ? `Ubah ${query.data.tag}` : 'Ubah aset'}
      back={[`/aset/${id}`, 'aset']}
    >
      <Loaded query={query}>
        {(a) => (
          <Loaded query={master}>
            {(m) => (
              <div className="max-w-3xl">
                <Form
                  onSubmit={(body) => send.mutate({ path: `/assets/${id}`, method: 'PUT', body })}
                  error={send.error}
                  busy={send.isPending}
                  submit="Simpan perubahan"
                  onCancel={() => void navigate(`/aset/${id}`)}
                >
                  <Fields master={m} asset={a} />
                </Form>
              </div>
            )}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}
