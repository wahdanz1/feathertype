// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdatePrompt } from './UpdatePrompt';
import { offerUpdate, resetAppUpdateForTests, setUnsavedWork } from '../../lib/appUpdate';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  resetAppUpdateForTests();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<MemoryRouter><UpdatePrompt /></MemoryRouter>));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const reload = () => container.querySelector('button');

describe('UpdatePrompt', () => {
  it('stays hidden until an update is waiting', () => {
    expect(container.textContent).toBe('');
  });

  it('reloads into the new version on click', () => {
    const apply = vi.fn(async () => {});
    act(() => offerUpdate(apply));
    expect(container.querySelector('[role="status"]')?.textContent).toContain('A new version of FeatherType is ready.');
    act(() => reload()!.click());
    expect(apply).toHaveBeenCalledOnce();
  });

  it('asks for unsaved tabs to be dealt with first', () => {
    act(() => {
      offerUpdate(async () => {});
      setUnsavedWork(true);
    });
    expect(container.textContent).toContain('Save or close unsaved tabs');
    expect(reload()!.disabled).toBe(true);
  });
});
