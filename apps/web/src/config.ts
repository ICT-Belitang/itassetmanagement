/** Dari /config.js, yang ditulis API dari .env saat berjalan. */
declare global {
  interface Window {
    __ITAM__?: { clerkPublishableKey?: string; publicUrl?: string };
  }
}
export const config = window.__ITAM__ ?? {};
