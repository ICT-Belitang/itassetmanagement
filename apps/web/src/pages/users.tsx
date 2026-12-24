import { PASSWORD_MAX, PASSWORD_MIN, roleLabel, type Role } from '@itam/shared';
import { useState } from 'react';
import { useGet, useSend } from '../api';
import { time } from '../format';
import type { Account } from '../types';
import {
  Badge,
  Button,
  Dialog,
  Form,
  Input,
  labels,
  Loaded,
  Page,
  Select,
  Table,
  useCan,
  useMe,
} from '../ui';

type Open = 'new' | { what: 'role' | 'password'; account: Account };

const roleHint =
  'Pemantau hanya melihat. Petugas IT mengelola aset. Admin juga mengatur pengguna dan data master.';

export function UsersPage() {
  const isAdmin = useCan('admin');
  const me = useMe();
  const query = useGet<Account[]>('/users', isAdmin);
  const [dialog, setDialog] = useState<Open | null>(null);
  const close = () => setDialog(null);
  if (!isAdmin)
    return (
      <Page title="Pengguna">
        <p>Halaman ini hanya untuk admin.</p>
      </Page>
    );
  return (
    <Page title="Pengguna" action={<Button onClick={() => setDialog('new')}>Buat akun</Button>}>
      <p className="mb-5 max-w-prose text-soft">
        Orang yang bisa masuk ke aplikasi ini. Akunnya dibuat oleh admin di sini.
      </p>
      <Loaded query={query}>
        {(accounts) => (
          <Table
            rows={accounts}
            empty="Belum ada pengguna."
            columns={[
              {
                head: 'Nama',
                cell: (r) => (
                  <span className="font-semibold">
                    {r.name}
                    {r.id === me?.id && ' (Anda)'}
                  </span>
                ),
                phone: 'title',
              },
              { head: 'Username', cell: (r) => r.username },
              {
                head: 'Peran',
                cell: (r) => (r.role ? roleLabel[r.role] : <Badge tone="stop">Tanpa akses</Badge>),
              },
              {
                head: 'Terakhir masuk',
                cell: (r) => time(r.lastSignInAt) ?? 'Belum pernah',
                phone: 'hide',
                size: 'extra',
              },
              {
                head: 'Tindakan',
                cell: (r) =>
                  r.id !== me?.id && (
                    <div className="flex flex-col items-stretch gap-2 lg:flex-row lg:justify-end">
                      <Button
                        look="plain"
                        aria-label={`Ubah peran ${r.name}`}
                        onClick={() => setDialog({ what: 'role', account: r })}
                      >
                        Ubah peran
                      </Button>
                      <Button
                        look="plain"
                        aria-label={`Ganti kata sandi ${r.name}`}
                        onClick={() => setDialog({ what: 'password', account: r })}
                      >
                        Ganti sandi
                      </Button>
                    </div>
                  ),
                right: true,
                phone: 'end',
              },
            ]}
          />
        )}
      </Loaded>
      {dialog === 'new' && <NewDialog onClose={close} />}
      {dialog && dialog !== 'new' && dialog.what === 'role' && (
        <RoleDialog account={dialog.account} onClose={close} />
      )}
      {dialog && dialog !== 'new' && dialog.what === 'password' && (
        <PasswordDialog account={dialog.account} onClose={close} />
      )}
    </Page>
  );
}

/** Sengaja terlihat: admin perlu membacanya untuk disampaikan ke orangnya. */
const PasswordField = () => (
  <Input
    label="Kata sandi"
    name="password"
    required
    minLength={PASSWORD_MIN}
    maxLength={PASSWORD_MAX}
    spellCheck={false}
    autoCapitalize="none"
    hint={`Minimal ${PASSWORD_MIN} karakter. Sampaikan langsung ke orangnya, lalu minta ia menggantinya di Akun saya.`}
  />
);

function NewDialog({ onClose }: { onClose: () => void }) {
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title="Buat akun">
      <Form
        onSubmit={(body) => send.mutate({ path: '/users', body })}
        error={send.error}
        busy={send.isPending}
        submit="Buat akun"
        onCancel={onClose}
      >
        <Input label="Nama" name="name" required maxLength={120} />
        <Input
          label="Username"
          name="username"
          required
          minLength={4}
          maxLength={64}
          spellCheck={false}
          autoCapitalize="none"
          hint="Dipakai untuk masuk. Minimal 4 karakter: huruf, angka, - atau _."
        />
        <PasswordField />
        <Select
          label="Peran"
          name="role"
          required
          defaultValue="staff"
          options={labels(roleLabel)}
          hint={roleHint}
        />
      </Form>
    </Dialog>
  );
}

function PasswordDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title={`Ganti kata sandi ${account.name}`}>
      <Form
        onSubmit={(body) =>
          send.mutate({ path: `/users/${account.id}/password`, method: 'PUT', body })
        }
        error={send.error}
        busy={send.isPending}
        submit="Ganti kata sandi"
        onCancel={onClose}
      >
        <p>
          Orang ini akan dikeluarkan dari semua perangkat dan masuk lagi dengan kata sandi baru.
        </p>
        <PasswordField />
      </Form>
    </Dialog>
  );
}

function RoleDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const send = useSend(onClose);
  return (
    <Dialog open onClose={onClose} title={`Peran ${account.name}`}>
      <Form
        onSubmit={(v) =>
          send.mutate({
            path: `/users/${account.id}/role`,
            method: 'PUT',
            body: { role: (v.role as Role) || null },
          })
        }
        error={send.error}
        busy={send.isPending}
        submit="Simpan peran"
        onCancel={onClose}
      >
        <Select
          label="Peran"
          name="role"
          defaultValue={account.role ?? ''}
          blank="Tanpa akses"
          options={labels(roleLabel)}
          hint={`${roleHint} Perubahan berlaku dalam sekitar satu menit.`}
        />
      </Form>
    </Dialog>
  );
}
