// Shared by the root bundle and the editor chunk, so it must stay free of editor code.

export type UpdateStatus = 'none' | 'ready' | 'blocked';

type Listener = () => void;

let apply: (() => Promise<void>) | null = null;
let unsavedWork = false;
const listeners = new Set<Listener>();

const emit = () => listeners.forEach((listener) => listener());

/** Dev and the desktop build ship without a service worker. */
export function serviceWorkerEnabled(mode: string, isProduction: boolean): boolean {
  return isProduction && mode !== 'tauri';
}

export function offerUpdate(applyUpdate: () => Promise<void>): void {
  apply = applyUpdate;
  emit();
}

export function setUnsavedWork(value: boolean): void {
  if (value === unsavedWork) return;
  unsavedWork = value;
  emit();
}

export function getUpdateStatus(): UpdateStatus {
  if (!apply) return 'none';
  return unsavedWork ? 'blocked' : 'ready';
}

export function subscribeUpdateStatus(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Reloading drops edits only when storage was too full to keep them, so this waits for a clean session.
export function applyUpdate(): Promise<void> {
  if (!apply || unsavedWork) return Promise.resolve();
  return apply();
}

export function resetAppUpdateForTests(): void {
  apply = null;
  unsavedWork = false;
  listeners.clear();
}
