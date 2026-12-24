import { useSyncExternalStore } from 'react';

/** Hanya ada di Chrome dan Edge, dan hanya lewat https (atau localhost). */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
let ready: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (e: InstallEvent | null) => {
  ready = e;
  for (const f of listeners) f();
};
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  set(e as InstallEvent);
});
window.addEventListener('appinstalled', () => set(null));

/** Fungsi untuk memasang aplikasi, atau null bila browser tidak menawarkannya. */
export function useInstall() {
  const event = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => ready,
  );
  return (
    event &&
    (() => {
      // Satu tawaran hanya bisa dipakai sekali.
      set(null);
      void event.prompt();
    })
  );
}
