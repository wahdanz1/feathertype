import { useEffect } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask } from '@tauri-apps/plugin-dialog';
import { flushPersistedState, useEditorStore } from '../store/useEditorStore';
import { setUnsavedWork } from '../lib/appUpdate';

const hasDirtyTabs = () => useEditorStore.getState().tabs.some((tab) => tab.isDirty);

async function confirmDesktopClose(): Promise<boolean> {
  try {
    return await ask('Some tabs have unsaved changes. Close anyway?', {
      title: 'Unsaved Changes',
      kind: 'warning',
      okLabel: 'Close',
      cancelLabel: 'Cancel',
    });
  } catch (error) {
    // A broken dialog must not leave a window that can never close.
    console.error('Close confirmation failed:', error);
    return true;
  }
}

export function useUnsavedChangesGuard(isDesktop: boolean) {
  useEffect(() => {
    if (isDesktop) {
      let unlisten: (() => void) | undefined;
      let disposed = false;
      getCurrentWindow()
        .onCloseRequested(async (event) => {
          // Throttled writes may still be queued, and the webview gets no pagehide on close.
          flushPersistedState();
          if (hasDirtyTabs() && !(await confirmDesktopClose())) event.preventDefault();
        })
        .then((stop) => {
          if (disposed) stop();
          else unlisten = stop;
        })
        .catch((error) => console.error('Close guard unavailable:', error));
      return () => {
        disposed = true;
        unlisten?.();
      };
    }

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasDirtyTabs()) return;
      event.preventDefault();
      // Older Safari only prompts when returnValue is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    const syncUnsavedWork = () => setUnsavedWork(hasDirtyTabs());
    syncUnsavedWork();
    const unsubscribe = useEditorStore.subscribe(syncUnsavedWork);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      unsubscribe();
      setUnsavedWork(false);
    };
  }, [isDesktop]);
}
