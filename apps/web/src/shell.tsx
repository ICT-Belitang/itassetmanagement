import { useClerk, useUser } from '@clerk/react';
import { hasRole, roleLabel, type Role } from '@itam/shared';
import {
  BadgeCheck,
  ClipboardCheck,
  Database,
  House,
  Laptop,
  Menu,
  Package,
  ScanLine,
  UserCog,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { ApiError, useGet } from './api';
import { useInstall } from './install';
import { Button, Dialog, Loaded, Problem } from './ui';

interface Item {
  to: string;
  name: string;
  icon: LucideIcon;
  group?: string;
  needs?: Role;
}
/** Empat yang pertama tampil di bilah bawah ponsel. */
const items: Item[] = [
  { to: '/', name: 'Beranda', icon: House },
  { to: '/aset', name: 'Aset', icon: Laptop },
  { to: '/pindai', name: 'Pindai', icon: ScanLine },
  { to: '/opname', name: 'Opname', icon: ClipboardCheck },
  { to: '/perbaikan', name: 'Perbaikan', icon: Wrench, group: 'Pengelolaan' },
  { to: '/lisensi', name: 'Lisensi', icon: BadgeCheck, group: 'Pengelolaan' },
  { to: '/barang', name: 'Habis pakai', icon: Package, group: 'Pengelolaan' },
  { to: '/karyawan', name: 'Karyawan', icon: Users, group: 'Data' },
  { to: '/master', name: 'Data master', icon: Database, group: 'Data' },
  { to: '/pengguna', name: 'Pengguna', icon: UserCog, group: 'Data', needs: 'admin' },
];

export const Logo = ({ className = '' }: { className?: string }) => (
  <img
    src="/logo-bpr.png"
    width={900}
    height={581}
    alt="BPR Belitang Panen Raya"
    className={`h-auto ${className}`}
  />
);

function Person({ role }: { role: Role }) {
  const { user } = useUser();
  const { signOut, openUserProfile } = useClerk();
  const name = user?.publicMetadata.name;
  return (
    <div>
      <p className="font-semibold break-words">
        {typeof name === 'string' ? name : (user?.fullName ?? user?.username)}
      </p>
      <p className="text-sm text-soft">{roleLabel[role]}</p>
      <div className="mt-1 flex gap-4">
        <button
          type="button"
          onClick={() => openUserProfile()}
          className="min-h-11 font-medium text-paddy hover:underline"
        >
          Akun saya
        </button>
        <button
          type="button"
          onClick={() => void signOut()}
          className="min-h-11 font-medium text-paddy hover:underline"
        >
          Keluar
        </button>
      </div>
    </div>
  );
}

function SideLinks({ list, onGo }: { list: Item[]; onGo?: () => void }) {
  return list.map(({ to, name, icon: Icon, group }, i) => (
    <div key={to}>
      {group && group !== list[i - 1]?.group && (
        <p className="px-3 pt-3 pb-0.5 text-sm text-soft">{group}</p>
      )}
      <NavLink
        to={to}
        end={to === '/'}
        onClick={onGo}
        className={({ isActive }) =>
          `flex min-h-11 items-center gap-3 rounded-lg border-l-4 px-3 ${isActive ? 'border-grain bg-paddy-soft font-semibold text-paddy' : 'border-transparent font-medium text-ink/85 hover:bg-field hover:text-paddy active:bg-line'}`
        }
      >
        <Icon size={20} aria-hidden /> {name}
      </NavLink>
    </div>
  ));
}

export function Shell() {
  const me = useGet<{ id: string; role: Role }>('/me');
  const [menu, setMenu] = useState(false);
  const { signOut } = useClerk();
  const install = useInstall();
  if (me.error instanceof ApiError && (me.error.status === 403 || me.error.status === 401)) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-5 py-16">
        <Logo className="w-36" />
        <h1 className="text-2xl font-semibold">Akun Anda belum punya akses</h1>
        <p>Minta admin IT memberi peran untuk akun ini di halaman Pengguna, lalu coba lagi.</p>
        <div className="flex gap-2">
          <Button onClick={() => void me.refetch()}>Coba lagi</Button>
          <Button look="plain" onClick={() => void signOut()}>
            Keluar
          </Button>
        </div>
      </main>
    );
  }
  if (!me.data)
    return (
      <main className="mx-auto max-w-6xl p-8">
        <Loaded query={me}>{() => null}</Loaded>
      </main>
    );

  const role = me.data.role;
  const mine = items.filter((i) => !i.needs || hasRole(role, i.needs));
  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[14.5rem_minmax(0,1fr)] print:block">
      <a
        href="#isi"
        className="sr-only z-50 rounded-lg bg-white px-4 py-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Langsung ke isi
      </a>
      <aside className="hidden border-r border-line bg-white md:block print:hidden">
        <div className="sticky top-0 flex h-dvh flex-col p-4">
          <Link to="/" className="mb-3 flex items-center gap-3 px-2">
            <Logo className="w-20" />
            <span className="text-lg font-semibold text-paddy">Aset IT</span>
          </Link>
          <nav aria-label="Menu utama" className="flex-1 overflow-y-auto">
            <SideLinks list={mine} />
          </nav>
          <div className="border-t border-line px-2 pt-3">
            <Person role={role} />
          </div>
        </div>
      </aside>

      <main id="isi" tabIndex={-1} className="min-w-0 outline-none">
        {me.error && (
          <div className="px-4 pt-4">
            <Problem error={me.error} />
          </div>
        )}
        <Outlet />
      </main>

      <nav
        aria-label="Menu utama"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {mine.slice(0, 4).map(({ to, name, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 border-t-4 text-xs ${isActive ? 'border-grain font-bold text-paddy' : 'border-transparent text-soft'}`
            }
          >
            <Icon size={22} aria-hidden /> {name}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMenu(true)}
          className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 border-t-4 border-transparent text-xs text-soft"
        >
          <Menu size={22} aria-hidden /> Lainnya
        </button>
      </nav>
      <Dialog open={menu} onClose={() => setMenu(false)} title="Menu lainnya">
        <SideLinks list={mine.slice(4)} onGo={() => setMenu(false)} />
        <div className="mt-4 border-t border-line pt-4">
          <Person role={role} />
        </div>
        {install && (
          <Button className="mt-3 w-full" onClick={install}>
            Pasang di ponsel ini
          </Button>
        )}
        <Button look="plain" className="mt-3 w-full" onClick={() => setMenu(false)}>
          Tutup
        </Button>
      </Dialog>
    </div>
  );
}
