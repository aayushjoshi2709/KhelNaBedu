// The web app's install offer, which Chrome, Edge and other Chromium browsers
// make once a page can be installed. It is kept here until the player presses
// Install. Phone builds use install.native.ts.
import { useSyncExternalStore } from 'react';

type Offer = Event & { prompt: () => Promise<unknown> };

let offer: Offer | null = null;
const watchers = new Set<() => void>();
function keep(next: Offer | null) {
  offer = next;
  watchers.forEach((w) => w());
}
function watch(w: () => void) {
  watchers.add(w);
  return () => {
    watchers.delete(w);
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // our button instead of the browser's own bar
    keep(e as Offer);
  });
  window.addEventListener('appinstalled', () => keep(null));
  // The service worker (public/sw.js). Not in development, where it would
  // answer with an old build.
  if (!__DEV__ && 'serviceWorker' in navigator) {
    // On a first visit, what loaded before the worker took over was not kept:
    // the icon font, so icons would be blank without a network. Ask for those
    // files again (the browser's own cache answers) so that the worker keeps them.
    if (!navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => {
          document.fonts.ready.then(() => {
            for (const { name } of performance.getEntriesByType('resource'))
              if (/\/(_expo|assets)\//.test(name)) fetch(name).catch(() => {});
          });
        },
        { once: true },
      );
    }
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

// `can` is true only while the browser is offering to install.
export function useInstall() {
  const can = useSyncExternalStore(watch, () => !!offer, () => false);
  return {
    can,
    install: () => {
      const o = offer;
      if (!o) return;
      keep(null); // an offer works once; the browser makes another if it still wants to
      o.prompt().catch(() => {});
    },
  };
}
