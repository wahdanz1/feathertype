import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type MouseEvent } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import type { Root } from 'hast';
import { toJsxRuntime, type Components, type ExtraProps } from 'hast-util-to-jsx-runtime';
import { useEditorStore } from '../store/useEditorStore';
import { isOpenableUrl, openExternal } from '../lib/externalLinks';
import { isTauri } from '../lib/platform';
import type { PreviewBlock } from '../lib/preview/parse';
import { PreviewParser, type ParserWorker } from '../lib/preview/protocol';
import { chunkBlocks, revealStep } from '../lib/preview/reveal';

// The preview waits for a typing pause instead of re-parsing on every key.
const RENDER_DELAY_MS = 150;

export function PreviewLink({ node: _node, href, ...rest }: ComponentProps<'a'> & ExtraProps) {
  if (href?.startsWith('#')) return <a {...rest} href={href} />;
  // No href at all, so neither a click nor the webview's own new-window handling can leave the app.
  if (!href || !isOpenableUrl(href)) return <a {...rest} />;
  if (!isTauri()) return <a {...rest} href={href} target="_blank" rel="noopener noreferrer" />;

  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    openExternal(href);
  };
  const openOnMiddleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button === 1) open(event);
  };
  return <a {...rest} href={href} onClick={open} onAuxClick={openOnMiddleClick} />;
}

const components: Partial<Components> = { a: PreviewLink };

// The options react-markdown renders with.
export function renderBlockJson(json: string) {
  const root: Root = { type: 'root', children: JSON.parse(json) };
  return toJsxRuntime(root, { Fragment, components, ignoreInvalidStyle: true, jsx, jsxs, passKeys: true, passNode: true });
}

const Block = memo(function Block({ json }: { json: string }) {
  return renderBlockJson(json);
});

const sameKeys = (a: { blocks: PreviewBlock[] }, b: { blocks: PreviewBlock[] }) =>
  a.blocks.length === b.blocks.length && a.blocks.every((block, i) => block.key === b.blocks[i].key);

const Chunk = memo(function Chunk({ blocks }: { blocks: PreviewBlock[] }) {
  return (
    <div className="preview-chunk">
      {blocks.map((block) => (
        <Block key={block.key} json={block.json} />
      ))}
    </div>
  );
}, sameKeys);

export function createPreviewWorker(): ParserWorker | null {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('../lib/preview/parse.worker.ts', import.meta.url), { type: 'module' });
}

function useParsedBlocks(source: string): PreviewBlock[] {
  const [blocks, setBlocks] = useState<PreviewBlock[]>([]);
  const parser = useRef<PreviewParser>(null);

  // Layout effects, so a small document shows before the first paint, not one frame later.
  useLayoutEffect(() => {
    const instance = new PreviewParser(setBlocks, createPreviewWorker);
    parser.current = instance;
    return () => instance.dispose();
  }, []);

  useLayoutEffect(() => {
    parser.current!.update(source);
  }, [source]);

  return blocks;
}

/** Mounts new blocks a budget at a time, so a large document never renders in one long task. */
function useRevealedBlocks(target: PreviewBlock[]): PreviewBlock[] {
  const [state, setState] = useState(() => ({ target, shown: revealStep([], target) }));
  let { shown } = state;
  if (state.target !== target) {
    shown = revealStep(state.shown, target);
    setState({ target, shown });
  }

  useEffect(() => {
    if (shown === target) return;
    const timer = setTimeout(() => setState((s) => ({ target: s.target, shown: revealStep(s.shown, s.target) })), 0);
    return () => clearTimeout(timer);
  }, [shown, target]);

  return shown;
}

const PreviewDocument = memo(function PreviewDocument({ source }: { source: string }) {
  const shown = useRevealedBlocks(useParsedBlocks(source));
  const chunks = useMemo(() => chunkBlocks(shown), [shown]);
  return chunks.map((chunk) => <Chunk key={chunk.key} blocks={chunk.blocks} />);
});

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function TabPreview({ tabId }: { tabId: string }) {
  const content = useEditorStore((s) => s.tabs.find((t) => t.id === tabId)?.content ?? '');
  return <PreviewDocument source={useDebouncedValue(content, RENDER_DELAY_MS)} />;
}

export function Preview() {
  const activeTabId = useEditorStore((s) => s.activeTabId);

  if (!activeTabId) {
    return null;
  }

  return (
    <div className="markdown-preview preview-pane text-secondary">
      <TabPreview key={activeTabId} tabId={activeTabId} />
    </div>
  );
}
