import { licenseTypeLabel } from '@itam/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useGet, useSend } from '../api';
import { day, daysLeft, rupiah } from '../format';
import type { License, LicenseDetail } from '../types';
import {
  Badge,
  Button,
  Check,
  Columns,
  Dialog,
  Empty,
  Facts,
  Form,
  Input,
  labels,
  Loaded,
  NumberInput,
  Page,
  Panel,
  Problem,
  Select,
  Table,
  Tabs,
  Tag,
  TextArea,
  textLink,
  useCan,
} from '../ui';
import { AssetField, EmployeeField, useMaster, VendorField } from './fields';

const Expiry = ({ l }: { l: License }) =>
  !l.isActive ? (
    <Badge tone="idle">Tidak aktif</Badge>
  ) : l.daysLeft === null ? (
    <Badge tone="good">Tanpa batas</Badge>
  ) : (
    <Badge tone={l.daysLeft < 0 ? 'stop' : l.daysLeft <= 60 ? 'busy' : 'good'}>
      {l.daysLeft > 60 ? 'Berlaku' : daysLeft(l.daysLeft)}
    </Badge>
  );

export function LicensesPage() {
  const query = useGet<License[]>('/licenses');
  const canEdit = useCan('staff');
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Lisensi"
      action={canEdit && <Button onClick={() => setAdding(true)}>Tambah lisensi</Button>}
    >
      <Loaded query={query}>
        {(rows) => (
          <Table
            rows={rows}
            to={(r) => `/lisensi/${r.id}`}
            empty="Belum ada lisensi. Catat satu supaya beranda bisa mengingatkan sebelum masa berlakunya habis."
            columns={[
              { head: 'Nama', cell: (r) => r.name, phone: 'title' },
              { head: 'Masa berlaku', cell: (r) => <Expiry l={r} />, phone: 'end' },
              { head: 'Berakhir', cell: (r) => day(r.expiresOn) },
              {
                head: 'Kursi terpakai',
                cell: (r) => (
                  <>
                    {r.used} dari {r.seats}
                    <span className="md:hidden"> kursi</span>
                  </>
                ),
                right: true,
              },
              { head: 'Jenis', cell: (r) => licenseTypeLabel[r.type] },
              { head: 'Vendor', cell: (r) => r.vendor, phone: 'hide' },
            ]}
          />
        )}
      </Loaded>
      {adding && (
        <LicenseForm
          onClose={() => setAdding(false)}
          onSaved={(id) => void navigate(`/lisensi/${id}`)}
        />
      )}
    </Page>
  );
}

function LicenseForm({
  license: l,
  onClose,
  onSaved,
}: {
  license?: LicenseDetail;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const master = useMaster();
  const [type, setType] = useState<License['type']>(l?.type ?? 'subscription');
  const send = useSend((r) => onSaved(r.id));
  return (
    <Dialog open onClose={onClose} title={l ? 'Ubah lisensi' : 'Tambah lisensi'}>
      <Loaded query={master}>
        {(m) => (
          <Form
            onSubmit={(v) =>
              send.mutate({
                path: l ? `/licenses/${l.id}` : '/licenses',
                method: l ? 'PUT' : 'POST',
                body: l ? v : { ...v, isActive: true },
              })
            }
            error={send.error}
            busy={send.isPending}
            submit="Simpan lisensi"
            onCancel={onClose}
          >
            <Input
              label="Nama"
              name="name"
              required
              maxLength={120}
              defaultValue={l?.name}
              placeholder="Contoh: Microsoft 365 Business"
            />
            <Columns>
              <Select
                label="Jenis"
                name="type"
                required
                value={type}
                onChange={(e) => setType(e.target.value as License['type'])}
                options={labels(licenseTypeLabel)}
              />
              <NumberInput label="Jumlah kursi" name="seats" required defaultValue={l?.seats} />
              <Input label="Mulai" name="startsOn" type="date" defaultValue={l?.startsOn ?? ''} />
              <Input
                label="Berakhir"
                name="expiresOn"
                type="date"
                required={type === 'subscription'}
                defaultValue={l?.expiresOn ?? ''}
              />
              <VendorField vendors={m.vendors} value={l?.vendorId} />
              <NumberInput
                label="Biaya (Rp)"
                name="cost"
                defaultValue={l?.cost ?? ''}
                hint="Angka saja, tanpa titik."
              />
            </Columns>
            <TextArea
              label="Kunci lisensi"
              name="licenseKey"
              maxLength={1000}
              rows={2}
              defaultValue={l?.licenseKey ?? ''}
              spellCheck={false}
              hint="Hanya terlihat oleh petugas IT dan admin."
            />
            <TextArea label="Catatan" name="notes" maxLength={2000} defaultValue={l?.notes ?? ''} />
            {l && <Check label="Masih digunakan" name="isActive" defaultChecked={l.isActive} />}
          </Form>
        )}
      </Loaded>
    </Dialog>
  );
}

export function LicensePage() {
  const { id = '' } = useParams();
  const query = useGet<LicenseDetail>(`/licenses/${id}`);
  const canEdit = useCan('staff');
  const [dialog, setDialog] = useState<'edit' | 'seat' | null>(null);
  const [showKey, setShowKey] = useState(false);
  const release = useSend();
  const l = query.data;
  const usable = !!l?.isActive && (l.daysLeft === null || l.daysLeft >= 0);
  return (
    <Page
      title={l?.name ?? 'Lisensi'}
      back={['/lisensi', 'daftar lisensi']}
      action={
        canEdit &&
        l && (
          <>
            {usable && l.used < l.seats && (
              <Button onClick={() => setDialog('seat')}>Beri kursi</Button>
            )}
            <Button look="plain" onClick={() => setDialog('edit')}>
              Ubah data
            </Button>
          </>
        )
      }
    >
      <Loaded query={query}>
        {(x) => (
          <div className="space-y-6">
            <Panel title="Data lisensi" action={<Expiry l={x} />}>
              <Facts
                items={[
                  ['Jenis', licenseTypeLabel[x.type]],
                  ['Mulai', day(x.startsOn)],
                  ['Berakhir', day(x.expiresOn) ?? 'Tanpa batas'],
                  ['Vendor', x.vendor],
                  ['Biaya', rupiah(x.cost)],
                ]}
              />
              {x.licenseKey && (
                <div className="mt-5 border-t border-line pt-4">
                  <button
                    type="button"
                    className={`${textLink} min-h-11`}
                    aria-expanded={showKey}
                    onClick={() => setShowKey(!showKey)}
                  >
                    {showKey ? 'Sembunyikan' : 'Tampilkan'} kunci lisensi
                  </button>
                  {showKey && (
                    <p className="mt-1 font-medium break-all whitespace-pre-line select-all">
                      {x.licenseKey}
                    </p>
                  )}
                </div>
              )}
              {x.hasKey && !x.licenseKey && (
                <p className="mt-5 text-soft">
                  Kunci lisensi tersimpan, hanya terlihat oleh petugas IT.
                </p>
              )}
              {x.notes && (
                <p className="mt-5 border-t border-line pt-4 whitespace-pre-line">{x.notes}</p>
              )}
            </Panel>
            <section>
              <h2 className="mb-3 text-lg font-semibold">
                {x.used} dari {x.seats} kursi terpakai
              </h2>
              <div className="mb-3 empty:hidden">
                <Problem error={release.error} />
              </div>
              {x.holders.length === 0 ? (
                <Empty>Belum ada yang memakai lisensi ini.</Empty>
              ) : (
                <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                  {x.holders.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2">
                      <span>
                        {h.assetId ? (
                          <Link to={`/aset/${h.assetId}`} className={textLink}>
                            <Tag>{h.assetTag!}</Tag> {h.assetName}
                          </Link>
                        ) : (
                          <b className="font-semibold">{h.employee}</b>
                        )}
                        <span className="block text-sm text-soft">Sejak {day(h.assignedAt)}</span>
                      </span>
                      {canEdit && (
                        <Button
                          look="plain"
                          disabled={release.isPending}
                          aria-label={`Lepaskan kursi ${h.employee ?? h.assetTag}`}
                          onClick={() =>
                            release.mutate({
                              path: `/licenses/${x.id}/seats/${h.id}`,
                              method: 'DELETE',
                            })
                          }
                        >
                          Lepaskan
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {dialog === 'edit' && (
              <LicenseForm
                license={x}
                onClose={() => setDialog(null)}
                onSaved={() => setDialog(null)}
              />
            )}
            {dialog === 'seat' && <SeatDialog id={x.id} onClose={() => setDialog(null)} />}
          </div>
        )}
      </Loaded>
    </Page>
  );
}

function SeatDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [to, setTo] = useState<'employee' | 'asset'>('employee');
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title="Beri kursi lisensi">
      <Tabs
        label="Diberikan kepada"
        value={to}
        onChange={setTo}
        options={[
          ['employee', 'Karyawan'],
          ['asset', 'Aset'],
        ]}
      />
      <Form
        onSubmit={(body) => send.mutate({ path: `/licenses/${id}/seats`, body })}
        error={send.error}
        busy={send.isPending}
        submit="Beri kursi"
        onCancel={onClose}
      >
        {to === 'employee' ? <EmployeeField required /> : <AssetField />}
      </Form>
    </Dialog>
  );
}
