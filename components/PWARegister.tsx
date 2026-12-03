'use client';

import { useEffect } from 'react';

export default function PWARegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => {
          keys
            .filter((k) => k === 'linuxlab-shell-v1' || k === 'linuxlab-shell-v2')
            .forEach((k) => {
              void caches.delete(k);
            });
        })
        .catch(() => undefined);
    }

    if (!('serviceWorker' in navigator)) return;

    const registerSw = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          void reg.update().catch(() => undefined);
        })
        .catch(() => undefined);
    };

    if (document.readyState === 'complete') {
      registerSw();
    } else {
      window.addEventListener('load', registerSw, { once: true });
    }
  }, []);

  return null;
}
