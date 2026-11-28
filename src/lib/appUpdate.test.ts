import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyUpdate,
  getUpdateStatus,
  offerUpdate,
  resetAppUpdateForTests,
  serviceWorkerEnabled,
  setUnsavedWork,
  subscribeUpdateStatus,
} from './appUpdate';

beforeEach(() => resetAppUpdateForTests());

describe('serviceWorkerEnabled', () => {
  it('registers only in the web production build', () => {
    expect(serviceWorkerEnabled('production', true)).toBe(true);
    expect(serviceWorkerEnabled('tauri', true)).toBe(false);
    expect(serviceWorkerEnabled('development', false)).toBe(false);
    expect(serviceWorkerEnabled('tauri', false)).toBe(false);
  });
});

describe('app update', () => {
  it('has nothing to offer until a new version is waiting', () => {
    expect(getUpdateStatus()).toBe('none');
    offerUpdate(async () => {});
    expect(getUpdateStatus()).toBe('ready');
  });

  it('applies the waiting version when the session is clean', async () => {
    const apply = vi.fn(async () => {});
    offerUpdate(apply);
    await applyUpdate();
    expect(apply).toHaveBeenCalledOnce();
  });

  it('will not reload over unsaved work', async () => {
    const apply = vi.fn(async () => {});
    offerUpdate(apply);
    setUnsavedWork(true);
    expect(getUpdateStatus()).toBe('blocked');
    await applyUpdate();
    expect(apply).not.toHaveBeenCalled();

    setUnsavedWork(false);
    await applyUpdate();
    expect(apply).toHaveBeenCalledOnce();
  });

  it('notifies subscribers only when the status can change', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeUpdateStatus(listener);
    setUnsavedWork(false);
    expect(listener).not.toHaveBeenCalled();
    offerUpdate(async () => {});
    setUnsavedWork(true);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    setUnsavedWork(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
