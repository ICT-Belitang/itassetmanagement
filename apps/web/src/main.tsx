import { idID } from '@clerk/localizations';
import { ClerkProvider, SignIn, useAuth } from '@clerk/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { queryClient } from './api';
import { AssetPage, AssetsPage, AssetTagPage } from './pages/assets';
import { AssetEditPage, AssetNewPage } from './pages/asset-form';
import { ConsumablePage, ConsumablesPage } from './pages/consumables';
import { EmployeesPage } from './pages/employees';
import { HomePage } from './pages/home';
import { LicensePage, LicensesPage } from './pages/licenses';
import { MasterPage } from './pages/master';
import { TicketPage, TicketsPage } from './pages/tickets';
import { UsersPage } from './pages/users';
import { Logo, Shell } from './shell';
import { LinkButton, Page } from './ui';
import './styles.css';

// Pembaca dan pembuat QR hanya diunduh saat halamannya dibuka.
const ScanPage = lazy(() => import('./pages/scan').then((m) => ({ default: m.ScanPage })));
const AuditsPage = lazy(() => import('./pages/audits').then((m) => ({ default: m.AuditsPage })));
const AuditPage = lazy(() => import('./pages/audits').then((m) => ({ default: m.AuditPage })));
const LabelsPage = lazy(() => import('./pages/labels').then((m) => ({ default: m.LabelsPage })));

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

/** Melengkapi terjemahan Clerk yang masih kosong, dan menyesuaikannya: akun di sini tanpa email. */
const wrongLogin = 'Username atau kata sandi salah.';
const localization = {
  ...idID,
  formFieldLabel__username: 'Username',
  formFieldInputPlaceholder__username: 'Ketik username',
  formFieldInputPlaceholder__password: 'Ketik kata sandi',
  signIn: {
    ...idID.signIn,
    alternativeMethods: {
      ...idID.signIn?.alternativeMethods,
      getHelp: {
        ...idID.signIn?.alternativeMethods?.getHelp,
        content: 'Lupa kata sandi? Minta admin aplikasi ini menggantinya di menu Pengguna.',
      },
    },
  },
  unstable__errors: {
    ...idID.unstable__errors,
    form_password_incorrect: wrongLogin,
    form_identifier_not_found: wrongLogin,
    form_password_or_identifier_incorrect: wrongLogin,
  },
};

function Gate() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { pathname, search } = useLocation();
  // Data milik pengguna sebelumnya tidak boleh tersisa setelah berganti akun.
  useEffect(() => () => queryClient.clear(), [userId]);
  if (!isLoaded)
    return (
      <p role="status" className="p-8 text-soft">
        Memeriksa login…
      </p>
    );
  if (!isSignedIn) {
    const back = pathname === '/' ? '' : `?redirect_url=${encodeURIComponent(pathname + search)}`;
    return <Navigate to={`/sign-in${back}`} replace />;
  }
  return <Shell key={userId} />;
}

const AuthPage = ({ title, children }: { title: string; children: ReactNode }) => {
  useEffect(() => {
    document.title = `${title} | Aset IT BPR`;
  }, [title]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-4 py-10">
      <Logo className="w-40" />
      <h1 className="text-center text-xl font-semibold text-paddy">Aset IT</h1>
      {children}
    </main>
  );
};

function App() {
  const navigate = useNavigate();
  return (
    <ClerkProvider
      publishableKey={publishableKey!}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      afterSignOutUrl="/sign-in"
      localization={localization}
      appearance={{
        variables: {
          colorPrimary: '#24420e',
          fontFamily: 'Hanken Grotesk Variable, system-ui, sans-serif',
        },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <Suspense
          fallback={
            <p role="status" className="p-8 text-soft">
              Memuat halaman…
            </p>
          }
        >
          <Routes>
            <Route
              path="/sign-in/*"
              element={
                <AuthPage title="Masuk">
                  <SignIn routing="path" path="/sign-in" withSignUp={false} />
                </AuthPage>
              }
            />
            <Route element={<Gate />}>
              <Route index element={<HomePage />} />
              <Route path="aset" element={<AssetsPage />} />
              <Route path="aset/baru" element={<AssetNewPage />} />
              <Route path="aset/:id" element={<AssetPage />} />
              <Route path="aset/:id/ubah" element={<AssetEditPage />} />
              <Route path="a/:tag" element={<AssetTagPage />} />
              <Route path="label" element={<LabelsPage />} />
              <Route path="pindai" element={<ScanPage />} />
              <Route path="opname" element={<AuditsPage />} />
              <Route path="opname/:id" element={<AuditPage />} />
              <Route path="perbaikan" element={<TicketsPage />} />
              <Route path="perbaikan/:id" element={<TicketPage />} />
              <Route path="lisensi" element={<LicensesPage />} />
              <Route path="lisensi/:id" element={<LicensePage />} />
              <Route path="barang" element={<ConsumablesPage />} />
              <Route path="barang/:id" element={<ConsumablePage />} />
              <Route path="karyawan" element={<EmployeesPage />} />
              <Route path="master" element={<MasterPage />} />
              <Route path="pengguna" element={<UsersPage />} />
              <Route
                path="*"
                element={
                  <Page title="Halaman tidak ditemukan">
                    <LinkButton to="/">Ke Beranda</LinkButton>
                  </Page>
                }
              />
            </Route>
          </Routes>
        </Suspense>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publishableKey ? (
      <BrowserRouter>
        <App />
      </BrowserRouter>
    ) : (
      <main className="p-8">
        <h1 className="text-xl font-semibold">Login belum dikonfigurasi</h1>
        <p>Isi VITE_CLERK_PUBLISHABLE_KEY di .env, lalu jalankan ulang.</p>
      </main>
    )}
  </StrictMode>,
);
