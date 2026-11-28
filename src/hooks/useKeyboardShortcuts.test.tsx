// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { Editor } from '../components/Editor';
import { TabBar } from '../components/TabBar';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import { useEditorStore } from '../store/useEditorStore';
import { handleSaveAsFile, handleSaveFile } from '../utils/fileOperations';
import { shortcutHint } from '../utils/shortcuts';
import type { Tab } from '../types';

const platform = vi.hoisted(() => ({ tauri: false }));
vi.mock('../lib/platform', () => ({ isTauri: () => platform.tauri }));

vi.mock('../utils/fileOperations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/fileOperations')>()),
  handleSaveFile: vi.fn(async () => true),
  handleSaveAsFile: vi.fn(async () => true),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no layout; CodeMirror's measure pass needs these to exist.
const emptyRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
Range.prototype.getClientRects = emptyRects;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let root: Root;
let container: HTMLDivElement;

const store = () => useEditorStore.getState();
const view = (): EditorView => store().editorView!;
const doc = () => view().state.doc.toString();

function Harness() {
  useKeyboardShortcuts();
  return <><TabBar /><Editor /></>;
}

const makeTab = (id: string, content = '', isDirty = false): Tab => ({ id, title: id.toUpperCase(), filePath: null, content, isDirty });

async function mount(content: string | Tab[], activeTabId = 'a') {
  const tabs = typeof content === 'string' ? [makeTab('a', content)] : content;
  useEditorStore.setState({
    tabs,
    activeTabId: tabs.length ? activeTabId : null,
    editorView: null,
    showPreview: false,
    unsavedChangesDialog: { isOpen: false, tabId: null },
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
}

// keyCode is what CodeMirror reads to recover the base key when Caps Lock or Shift changes e.key.
function press(target: EventTarget, init: KeyboardEventInit & { keyCode?: number }) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  if (init.keyCode) Object.defineProperty(event, 'keyCode', { value: init.keyCode });
  act(() => { target.dispatchEvent(event); });
  return event;
}

beforeEach(() => {
  vi.clearAllMocks();
  platform.tauri = false;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('editing shortcuts', () => {
  it('Ctrl+I in a word italicises only that word', async () => {
    await mount('hello world foo bar');
    act(() => view().dispatch({ selection: { anchor: 8 } }));
    press(view().contentDOM, { key: 'i', code: 'KeyI', keyCode: 73, ctrlKey: true });
    expect(doc()).toBe('hello _world_ foo bar');
  });

  it('Ctrl+B with Caps Lock still bolds', async () => {
    await mount('hello world');
    act(() => view().dispatch({ selection: { anchor: 8 } }));
    press(view().contentDOM, { key: 'B', code: 'KeyB', keyCode: 66, ctrlKey: true });
    expect(doc()).toBe('hello **world**');
  });

  it('Ctrl+B in the tab rename input leaves the document alone', async () => {
    await mount('hello world');
    act(() => {
      container.querySelector('[role="tab"] span')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Tab name"]')!;
    expect(document.activeElement).toBe(input);
    press(input, { key: 'b', code: 'KeyB', keyCode: 66, ctrlKey: true });
    expect(doc()).toBe('hello world');
  });
});

describe('app shortcuts', () => {
  it('Ctrl+S with Caps Lock saves and blocks the browser save dialog', async () => {
    await mount('text');
    const event = press(document.body, { key: 'S', code: 'KeyS', keyCode: 83, ctrlKey: true });
    expect(handleSaveFile).toHaveBeenCalledTimes(1);
    expect(handleSaveAsFile).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('Ctrl+Shift+S with Caps Lock saves as', async () => {
    await mount('text');
    press(document.body, { key: 's', code: 'KeyS', keyCode: 83, ctrlKey: true, shiftKey: true });
    expect(handleSaveAsFile).toHaveBeenCalledTimes(1);
    expect(handleSaveFile).not.toHaveBeenCalled();
  });

  it('AltGr+\\ is not taken for Ctrl+\\ (toggle preview)', async () => {
    await mount('');
    const event = press(document.body, { key: '\\', code: 'Minus', ctrlKey: true, altKey: true });
    expect(store().showPreview).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });

  it('Ctrl+Shift+P and Ctrl+\\ both toggle preview', async () => {
    await mount('');
    press(document.body, { key: 'P', code: 'KeyP', ctrlKey: true, shiftKey: true });
    expect(store().showPreview).toBe(true);
    press(document.body, { key: '\\', code: 'Backslash', ctrlKey: true });
    expect(store().showPreview).toBe(false);
  });
});

describe('tab shortcuts', () => {
  const threeTabs = () => mount([makeTab('a', 'alpha'), makeTab('b', 'bravo'), makeTab('c', 'charlie')], 'b');
  const active = () => store().activeTabId;
  const ids = () => store().tabs.map((t) => t.id);
  const activeTab = () => container.querySelector('[role="tab"][aria-selected="true"]');

  const next: [string, KeyboardEventInit][] = [
    ['Ctrl+Tab', { key: 'Tab', code: 'Tab', ctrlKey: true }],
    ['Ctrl+PageDown', { key: 'PageDown', code: 'PageDown', ctrlKey: true }],
    ['Alt+PageDown', { key: 'PageDown', code: 'PageDown', altKey: true }],
  ];
  const previous: [string, KeyboardEventInit][] = [
    ['Ctrl+Shift+Tab', { key: 'Tab', code: 'Tab', ctrlKey: true, shiftKey: true }],
    ['Ctrl+PageUp', { key: 'PageUp', code: 'PageUp', ctrlKey: true }],
    ['Alt+PageUp', { key: 'PageUp', code: 'PageUp', altKey: true }],
  ];
  const close: [string, KeyboardEventInit][] = [
    ['Ctrl+W', { key: 'w', code: 'KeyW', ctrlKey: true }],
    ['Alt+W', { key: 'w', code: 'KeyW', altKey: true }],
  ];

  it.each(next)('%s moves to the next tab and wraps from the last to the first', async (_, init) => {
    await threeTabs();
    const event = press(view().contentDOM, init);
    expect(active()).toBe('c');
    expect(event.defaultPrevented).toBe(true);
    press(view().contentDOM, init);
    expect(active()).toBe('a');
  });

  it.each(previous)('%s moves to the previous tab and wraps from the first to the last', async (_, init) => {
    await threeTabs();
    press(view().contentDOM, init);
    expect(active()).toBe('a');
    press(view().contentDOM, init);
    expect(active()).toBe('c');
  });

  it.each(close)('%s closes the active clean tab', async (_, init) => {
    await threeTabs();
    const event = press(view().contentDOM, init);
    expect(ids()).toEqual(['a', 'c']);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each(close)('%s on a dirty tab opens the unsaved-changes dialog instead', async (_, init) => {
    await mount([makeTab('a'), makeTab('b', 'edited', true)], 'b');
    press(view().contentDOM, init);
    expect(ids()).toEqual(['a', 'b']);
    expect(store().unsavedChangesDialog).toEqual({ isOpen: true, tabId: 'b' });
  });

  it('Alt+W and Ctrl+PageDown work with Caps Lock', async () => {
    await threeTabs();
    press(view().contentDOM, { key: 'W', code: 'KeyW', altKey: true });
    expect(ids()).toEqual(['a', 'c']);
    press(view().contentDOM, { key: 'PageDown', code: 'PageDown', ctrlKey: true });
    expect(active()).toBe('a');
  });

  it('Ctrl+Tab in the editor switches tabs without indenting, and focus lands in the new editor', async () => {
    await threeTabs();
    const before = view();
    press(before.contentDOM, { key: 'Tab', code: 'Tab', keyCode: 9, ctrlKey: true });
    expect(before.state.doc.toString()).toBe('bravo');
    expect(active()).toBe('c');
    expect(doc()).toBe('charlie');
    expect(document.activeElement).toBe(view().contentDOM);
  });

  it('with focus in the tablist, focus follows to the newly active tab', async () => {
    await threeTabs();
    act(() => (activeTab() as HTMLElement).focus());
    press(document.activeElement!, { key: 'PageUp', code: 'PageUp', altKey: true });
    expect(active()).toBe('a');
    expect(document.activeElement).toBe(activeTab());
    expect(activeTab()!.textContent).toBe('A');
  });

  it('does nothing while renaming a tab', async () => {
    await threeTabs();
    act(() => {
      activeTab()!.querySelector('span')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Tab name"]')!;
    press(input, { key: 'Tab', code: 'Tab', ctrlKey: true });
    press(input, { key: 'w', code: 'KeyW', altKey: true });
    expect(active()).toBe('b');
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(document.activeElement).toBe(input);
  });

  it('next and previous are no-ops with a single tab, and close is a no-op with none', async () => {
    await mount('only');
    press(view().contentDOM, { key: 'Tab', code: 'Tab', ctrlKey: true });
    press(view().contentDOM, { key: 'PageUp', code: 'PageUp', altKey: true });
    expect(active()).toBe('a');
    press(view().contentDOM, { key: 'w', code: 'KeyW', ctrlKey: true });
    expect(ids()).toEqual([]);
    expect(() => {
      press(document.body, { key: 'w', code: 'KeyW', altKey: true });
      press(document.body, { key: 'PageDown', code: 'PageDown', ctrlKey: true });
    }).not.toThrow();
    expect(active()).toBeNull();
  });

  it('hints show the Alt keys on the web and the Ctrl keys on desktop', () => {
    expect([shortcutHint('closeTab'), shortcutHint('nextTab'), shortcutHint('previousTab')])
      .toEqual(['Alt+W', 'Alt+PageDown', 'Alt+PageUp']);
    platform.tauri = true;
    expect([shortcutHint('closeTab'), shortcutHint('nextTab'), shortcutHint('previousTab')])
      .toEqual(['Ctrl+W', 'Ctrl+Tab', 'Ctrl+Shift+Tab']);
  });
});
