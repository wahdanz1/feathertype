import { registerSW } from 'virtual:pwa-register';
import { offerUpdate } from './appUpdate';

// A tab left open for days would otherwise only learn about a deploy on its next full load.
const UPDATE_CHECK_MS = 60 * 60 * 1000;

export function registerServiceWorker(): void {
  const updateServiceWorker = registerSW({
    onNeedRefresh: () => offerUpdate(() => updateServiceWorker(true)),
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      setInterval(() => {
        // Offline checks fail; the next interval tries again.
        registration.update().catch(() => {});
      }, UPDATE_CHECK_MS);
    },
  });
}
