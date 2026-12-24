import { ASSET_STATUS, assetStatusLabel, type AssetStatus } from '@itam/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useGet } from '../api';
import { code, daysLeft } from '../format';
import type { Dashboard } from '../types';
import { Loaded, Page, Tag, textLink, TicketBadge, useCan } from '../ui';
import { useMaster } from './fields';

interface Todo {
  key: string;
  to: string;
  what: ReactNode;
  state: ReactNode;
  urgent?: boolean;
}

export function HomePage() {
  const query = useGet<Dashboard>('/dashboard');
  return (
    <Page title="Beranda" heading="Yang perlu ditindak">
      <Loaded query={query}>
        {(d) => (d.bySite.length === 0 ? <FirstSteps /> : <Work d={d} />)}
      </Loaded>
    </Page>
  );
}

const asset = (tag: string, name: string) => (
  <>
    <Tag>{tag}</Tag> {name}
  </>
);

function Work({ d }: { d: Dashboard }) {
  // Tanpa halaman daftar yang menampilkan persis isi ini, semua barisnya tampil di sini.
  const groups: [title: string, all: string | null, rows: Todo[]][] = [
    [
      'Terlambat dikembalikan',
      null,
      d.overdue.map((r) => ({
        key: r.assetId,
        to: `/aset/${r.assetId}`,
        what: (
          <>
            {asset(r.tag, r.name)} <span className="text-soft">oleh {r.employee}</span>
          </>
        ),
        state: `${r.daysLate} hari`,
        urgent: true,
      })),
    ],
    [
      'Perbaikan yang berjalan',
      '/perbaikan',
      d.openTickets.map((r) => ({
        key: r.id,
        to: `/perbaikan/${r.id}`,
        what: (
          <>
            <Tag>{r.tag}</Tag> {r.title}
          </>
        ),
        state: (
          <span className="inline-flex items-center gap-2">
            {r.days > 0 && `${r.days} hari`}
            <TicketBadge status={r.status} />
          </span>
        ),
      })),
    ],
    [
      'Stok menipis',
      '/barang',
      d.lowStock.map((r) => ({
        key: r.id,
        to: `/barang/${r.id}`,
        what: (
          <>
            {r.name} <span className="text-soft">{r.site}</span>
          </>
        ),
        state: r.stock === 0 ? 'Habis' : `Sisa ${r.stock} ${r.unit}, minimum ${r.minStock}`,
        urgent: r.stock === 0,
      })),
    ],
    [
      'Lisensi segera berakhir',
      '/lisensi',
      d.expiring.map((r) => ({
        key: r.id,
        to: `/lisensi/${r.id}`,
        what: r.name,
        state: daysLeft(r.daysLeft),
        urgent: r.daysLeft < 0,
      })),
    ],
    [
      'Stock opname berjalan',
      '/opname',
      d.openAudits.map((r) => ({
        key: r.id,
        to: `/opname/${r.id}`,
        what: (
          <>
            {r.name} <span className="text-soft">{code('SO', r.number)}</span>
          </>
        ),
        state: `${r.pending} belum dipindai`,
      })),
    ],
    [
      'Garansi segera berakhir',
      null,
      d.warranties.map((r) => ({
        key: r.assetId,
        to: `/aset/${r.assetId}`,
        what: asset(r.tag, r.name),
        state: daysLeft(r.daysLeft),
      })),
    ],
  ];
  const active = groups.filter(([, , rows]) => rows.length > 0);
  return (
    <div className="space-y-12">
      {active.length === 0 ? (
        <p className="rounded-xl bg-paddy-soft px-5 py-6 text-paddy">
          Tidak ada yang mendesak. Tidak ada aset terlambat, tiket terbuka, stok menipis, atau masa
          berlaku yang hampir habis.
        </p>
      ) : (
        <div className="space-y-8">
          {active.map(([title, all, rows]) => (
            <section key={title}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  {title} <span className="font-normal text-soft">({rows.length})</span>
                </h2>
                {all && rows.length > 5 && (
                  <Link to={all} className={textLink}>
                    Lihat semua
                  </Link>
                )}
              </div>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
                {(all ? rows.slice(0, 5) : rows).map((r) => (
                  <li key={r.key}>
                    <Link
                      to={r.to}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-field active:bg-line"
                    >
                      <span className="min-w-0 font-medium">{r.what}</span>
                      <span className={r.urgent ? 'font-semibold text-stop' : 'text-soft'}>
                        {r.state}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <SiteTable rows={d.bySite} />
    </div>
  );
}

function SiteTable({ rows }: { rows: Dashboard['bySite'] }) {
  const sites = [...new Map(rows.map((r) => [r.siteId, r.site]))];
  const n = (id: string, s: AssetStatus) =>
    rows.find((r) => r.siteId === id && r.status === s)?.n ?? 0;
  // Status yang tidak dipakai di mana pun tidak perlu kolom.
  const shown = ASSET_STATUS.filter((s) => rows.some((r) => r.status === s));
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Aset per site</h2>
      <div className="overflow-x-auto">
        <table className="w-full max-w-3xl text-right">
          <thead className="border-b border-edge text-sm text-soft">
            <tr>
              <th className="py-2 pr-4 text-left font-medium">Site</th>
              {shown.map((s) => (
                <th key={s} className="px-3 py-2 font-medium">
                  {assetStatusLabel[s]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sites.map(([id, name]) => (
              <tr key={id} className="border-b border-line">
                <th scope="row" className="py-1 pr-4 text-left font-medium">
                  <Link
                    to={`/aset?siteId=${id}`}
                    className="inline-flex min-h-11 items-center text-paddy hover:underline"
                  >
                    {name}
                  </Link>
                </th>
                {shown.map((s) => (
                  <td key={s} className="px-3">
                    {n(id, s) ? (
                      <Link
                        to={`/aset?siteId=${id}&status=${s}`}
                        aria-label={`${n(id, s)} aset ${assetStatusLabel[s]} di ${name}`}
                        className="inline-flex min-h-11 min-w-8 items-center justify-end hover:underline"
                      >
                        {n(id, s)}
                      </Link>
                    ) : (
                      <span className="text-soft">0</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FirstSteps() {
  const { data } = useMaster();
  const canEdit = useCan('staff');
  const isAdmin = useCan('admin');
  if (!canEdit)
    return <p className="text-soft">Belum ada aset terdaftar. Petugas IT yang mendaftarkannya.</p>;
  const hasSite = !!data?.sites.length;
  return (
    <div className="max-w-xl space-y-4">
      <p>Belum ada aset terdaftar, jadi belum ada yang bisa ditampilkan di sini.</p>
      {hasSite ? (
        <p>
          <Link to="/aset/baru" className={textLink}>
            Daftarkan aset pertama
          </Link>
          , lalu cetak labelnya dari halaman aset itu.
        </p>
      ) : isAdmin ? (
        <p>
          Mulai dengan{' '}
          <Link to="/master" className={textLink}>
            menambah site
          </Link>
          : setiap aset harus tercatat di satu site.
        </p>
      ) : (
        <p>Minta admin menambah site di Data master. Setiap aset harus tercatat di satu site.</p>
      )}
    </div>
  );
}
