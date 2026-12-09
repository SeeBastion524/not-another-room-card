// Overview / details for all cards of a page: one tap on any room icon switches them all. Remembered per
// device and dashboard page (a wall panel may stay in the overview, the phone in the details).
export type ViewMode = 'overview' | 'details';

const EVENT = 'arc-view-mode';
const key = (): string => `arc-view:${location.pathname}`;

export function readViewMode(fallback: ViewMode): ViewMode {
  try {
    const v = localStorage.getItem(key());
    return v === 'overview' || v === 'details' ? v : fallback;
  } catch {
    return fallback;
  }
}

export function setViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(key(), mode);
  } catch {
    /* private mode / blocked storage: switch for this page view only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { mode, path: location.pathname } }));
}

/** listen for switches from other cards of the same page; returns the unsubscribe function */
export function onViewMode(cb: (mode: ViewMode) => void): () => void {
  const h = (e: Event): void => {
    const d = (e as CustomEvent<{ mode: ViewMode; path: string }>).detail;
    if (d?.path === location.pathname) cb(d.mode);
  };
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
