// @vitest-environment jsdom
import { Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { afterEach, describe, expect, it } from 'vitest';
import { PreviewLink, renderBlockJson } from './Preview';
import { parseBlocks } from '../lib/preview/parse';
import { FEATURES, generateMarkdown } from '../lib/preview/sampleMarkdown';

// The preview used to render through react-markdown; the block renderer must produce the same HTML.
const before = (markdown: string) =>
  renderToStaticMarkup(
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: PreviewLink }}>
      {markdown}
    </ReactMarkdown>,
  );

const after = (markdown: string) =>
  renderToStaticMarkup(
    <>
      {parseBlocks(markdown).map((block) => (
        <Fragment key={block.key}>{renderBlockJson(block.json)}</Fragment>
      ))}
    </>,
  );

const fixtures: [string, string][] = [
  ['empty', ''],
  ['whitespace only', '  \n\n\t\n'],
  ['features', FEATURES],
  ['each feature alone', FEATURES.split('\n\n').join('\n\n\n')],
  ['generated 200 KB', generateMarkdown(200_000)],
];

afterEach(() => {
  delete window.__TAURI_INTERNALS__;
});

describe('preview rendering parity with react-markdown', () => {
  it.each(fixtures)('%s (web)', (_name, markdown) => {
    expect(after(markdown)).toBe(before(markdown));
  });

  it.each(fixtures)('%s (desktop)', (_name, markdown) => {
    window.__TAURI_INTERNALS__ = {};
    expect(after(markdown)).toBe(before(markdown));
  });

  it('renders the features fixture to non-trivial HTML', () => {
    const html = after(FEATURES);
    for (const fragment of ['<table>', 'type="checkbox"', 'data-footnotes', '<pre><code class="language-ts">', '&lt;div']) {
      expect(html).toContain(fragment);
    }
  });
});
