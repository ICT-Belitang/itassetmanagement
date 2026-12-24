import { useDeferredValue, useState } from 'react';
import { useGet } from '../api';
import type { AssetRow, Employee, Master, Vendor } from '../types';
import { Combo, Select, type Choice } from '../ui';

export const useMaster = () => useGet<Master>('/master');

/** Yang aktif, ditambah yang sedang terpilih walau sudah dinonaktifkan. */
const pickable = <T extends { id: string; name: string; isActive: boolean }>(
  rows: T[],
  current?: string | null,
) =>
  rows.filter((r) => r.isActive || r.id === current).map((r): [string, string] => [r.id, r.name]);

export function PlaceFields({
  master,
  siteId,
  locationId,
  siteLabel = 'Site',
}: {
  master: Master;
  siteId?: string | undefined;
  locationId?: string | null | undefined;
  siteLabel?: string;
}) {
  const sites = pickable(master.sites, siteId);
  const [site, setSite] = useState(siteId ?? (sites.length === 1 ? sites[0]![0] : ''));
  return (
    <>
      <Select
        label={siteLabel}
        name="siteId"
        required
        value={site}
        onChange={(e) => setSite(e.target.value)}
        blank="Pilih site"
        options={sites}
      />
      <Select
        key={site}
        label="Lokasi"
        name="locationId"
        disabled={!site}
        blank={site ? 'Tidak ditentukan' : 'Pilih site dulu'}
        defaultValue={site === siteId ? (locationId ?? '') : ''}
        options={pickable(
          master.locations.filter((l) => l.siteId === site),
          locationId,
        )}
      />
    </>
  );
}

export const VendorField = ({
  vendors,
  value,
  required,
}: {
  vendors: Vendor[];
  value?: string | null | undefined;
  required?: boolean;
}) => (
  <Select
    label="Vendor"
    name="vendorId"
    defaultValue={value ?? ''}
    required={required}
    blank={required ? 'Pilih vendor' : 'Tidak ada'}
    options={pickable(vendors, value)}
  />
);

export function EmployeeField({
  required,
  label = 'Karyawan',
}: {
  required?: boolean;
  label?: string;
}) {
  const { data = [] } = useGet<Employee[]>('/employees');
  const choices = data
    .filter((e) => e.isActive)
    .map((e): Choice => ({
      id: e.id,
      label: e.name,
      hint: [e.nik, e.department].filter(Boolean).join(', '),
    }));
  return (
    <Combo
      label={label}
      name="employeeId"
      required={required ?? false}
      choices={choices}
      placeholder="Ketik nama atau NIK"
    />
  );
}

export function AssetField({ start }: { start?: Choice | undefined }) {
  const [text, setText] = useState('');
  const q = useDeferredValue(text);
  const { data } = useGet<{ rows: AssetRow[] }>(`/assets?pageSize=20&q=${encodeURIComponent(q)}`);
  const choices = (data?.rows ?? [])
    .filter((a) => a.status !== 'retired' && a.status !== 'lost')
    .map((a): Choice => ({
      id: a.id,
      label: `${a.tag} ${a.name}`,
      hint: a.employee ?? a.siteName,
    }));
  return (
    <Combo
      label="Aset"
      name="assetId"
      required
      choices={choices}
      onSearch={setText}
      {...(start && { start })}
      placeholder="Ketik kode, nama, atau nomor seri"
    />
  );
}
