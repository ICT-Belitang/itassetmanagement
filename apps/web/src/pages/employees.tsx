import { useState } from 'react';
import { Link } from 'react-router';
import { useGet, useSend } from '../api';
import type { Employee, Master } from '../types';
import {
  Badge,
  Button,
  Check,
  Columns,
  Dialog,
  Form,
  Input,
  inputClass,
  Loaded,
  Page,
  Select,
  Table,
  textLink,
  useCan,
} from '../ui';
import { useMaster } from './fields';

export function EmployeesPage() {
  const query = useGet<Employee[]>('/employees');
  const master = useMaster();
  const canEdit = useCan('staff');
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Employee | 'new' | null>(null);
  const site = (id: string | null) => master.data?.sites.find((s) => s.id === id)?.name;
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    <Page
      title="Karyawan"
      action={canEdit && <Button onClick={() => setEditing('new')}>Tambah karyawan</Button>}
    >
      <p className="mb-5 max-w-prose text-soft">
        Orang yang memegang aset. Mereka tidak perlu punya akun untuk masuk ke aplikasi ini.
      </p>
      <Loaded query={query}>
        {(all) => {
          const rows = all.filter((e) => {
            const s = `${e.name} ${e.nik ?? ''} ${e.department ?? ''}`.toLowerCase();
            return words.every((w) => s.includes(w));
          });
          return (
            <>
              {all.length > 0 && (
                <label className="mb-4 block max-w-sm">
                  <span className="mb-1 block text-sm text-soft">Cari</span>
                  <input
                    type="search"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Nama, NIK, atau bagian"
                    className={inputClass}
                  />
                </label>
              )}
              <Table
                rows={rows}
                empty={
                  all.length
                    ? 'Tidak ada karyawan yang cocok.'
                    : 'Belum ada karyawan. Tambahkan dulu sebelum menyerahkan aset.'
                }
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
                  { head: 'NIK', cell: (r) => r.nik },
                  { head: 'Bagian', cell: (r) => r.department },
                  { head: 'Site', cell: (r) => site(r.siteId) },
                  {
                    head: 'Aset dipegang',
                    cell: (r) =>
                      r.assetCount ? (
                        <Link to={`/aset?employeeId=${r.id}`} className={textLink}>
                          {r.assetCount} aset
                        </Link>
                      ) : (
                        <span className="text-soft">Tidak ada</span>
                      ),
                  },
                  ...(canEdit
                    ? [
                        {
                          head: 'Tindakan',
                          cell: (r: Employee) => (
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
            </>
          );
        }}
      </Loaded>
      {editing && master.data && (
        <EmployeeForm
          employee={editing === 'new' ? undefined : editing}
          master={master.data}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

function EmployeeForm({
  employee: e,
  master,
  onClose,
}: {
  employee: Employee | undefined;
  master: Master;
  onClose: () => void;
}) {
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title={e ? 'Ubah karyawan' : 'Tambah karyawan'}>
      <Form
        onSubmit={(v) =>
          send.mutate(
            e
              ? { path: `/employees/${e.id}`, method: 'PUT', body: v }
              : { path: '/employees', body: { ...v, isActive: true } },
          )
        }
        error={send.error}
        busy={send.isPending}
        submit="Simpan karyawan"
        onCancel={onClose}
      >
        <Input label="Nama" name="name" required maxLength={120} defaultValue={e?.name} />
        <Columns>
          <Input label="NIK" name="nik" maxLength={40} defaultValue={e?.nik ?? ''} />
          <Input
            label="Bagian"
            name="department"
            maxLength={120}
            defaultValue={e?.department ?? ''}
          />
          <Select
            label="Site"
            name="siteId"
            defaultValue={e?.siteId ?? ''}
            blank="Tidak ditentukan"
            options={master.sites
              .filter((s) => s.isActive || s.id === e?.siteId)
              .map((s) => [s.id, s.name])}
          />
          <Input
            label="Telepon"
            name="phone"
            type="tel"
            maxLength={40}
            defaultValue={e?.phone ?? ''}
          />
        </Columns>
        <Input
          label="Email"
          name="email"
          type="email"
          maxLength={200}
          defaultValue={e?.email ?? ''}
        />
        {e && <Check label="Masih bekerja" name="isActive" defaultChecked={e.isActive} />}
      </Form>
    </Dialog>
  );
}
