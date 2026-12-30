import { ref } from 'vue';
export const updateReady = ref(false);
export function watchUpdates(reg: ServiceWorkerRegistration) {
  function inspect() {
    if (reg.waiting && navigator.serviceWorker.controller) updateReady.value = true;
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = true;
    });
  }
  reg.addEventListener('updatefound', inspect);
  inspect();
  // A suspended PWA may be reopened without navigation. Never interrupt a test.
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - last >= 3600000) {
      last = Date.now();
      void reg.update().catch(() => {});
    }
  });
}
