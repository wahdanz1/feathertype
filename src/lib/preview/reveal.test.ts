import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseBlocks, type PreviewBlock } from './parse';
import { chunkBlocks, FLUSH_TOP, REVEAL_BUDGET, revealStep } from './reveal';
import { generateMarkdown } from './sampleMarkdown';

const doc = generateMarkdown(1_000_000);
const blocks = parseBlocks(doc);

const block = (key: string, weight = 1): PreviewBlock => ({ key, hash: 1, weight, json: '[]', tag: 'p' });
const newWeight = (shown: readonly PreviewBlock[], next: PreviewBlock[]) => {
  const before = new Set(shown.map((b) => b.key));
  return next.filter((b) => !before.has(b.key)).reduce((sum, b) => sum + b.weight, 0);
};

describe('revealStep', () => {
  it('reveals a 1 MB document in steps that each mount at most the budget', () => {
    let shown: PreviewBlock[] = [];
    let steps = 0;
    while (shown !== blocks) {
      const next = revealStep(shown, blocks);
      expect(next.length).toBeGreaterThan(shown.length);
      expect(newWeight(shown, next)).toBeLessThanOrEqual(REVEAL_BUDGET);
      shown = next;
      steps++;
    }
    expect(steps).toBeGreaterThan(10);
  });

  it('shows an edit to a fully shown document in one step', () => {
    const edited = parseBlocks(doc.replace('Section 500:', 'Section 500 edited:'));
    expect(newWeight(blocks, edited)).toBeLessThan(50);
    expect(revealStep(blocks, edited)).toBe(edited);
  });

  it('keeps blocks already on screen while new ones before them are still to come', () => {
    const big = (key: string) => block(key, REVEAL_BUDGET);
    const target = [big('new1'), big('new2'), block('old1'), big('new3'), block('old2')];
    const step = revealStep([block('old1'), block('old2')], target);
    expect(step.map((b) => b.key)).toEqual(['new1', 'old1', 'old2']);
    expect(revealStep(step, target).map((b) => b.key)).toEqual(['new1', 'new2', 'old1', 'old2']);
  });

  it('always makes progress, even on a block heavier than the budget', () => {
    const target = [block('a'), block('heavy', REVEAL_BUDGET * 3), block('b')];
    expect(revealStep([block('a')], target).map((b) => b.key)).toEqual(['a', 'heavy']);
  });
});

describe('chunkBlocks', () => {
  it('keeps every other chunk when a block is inserted', () => {
    const before = chunkBlocks(blocks);
    const inserted = parseBlocks(doc.replace('## Section 500:', 'A new paragraph.\n\n## Section 500:'));
    const after = chunkBlocks(inserted);

    const signature = (c: { blocks: PreviewBlock[] }) => c.blocks.map((b) => b.key).join();
    const kept = new Set(before.map(signature));
    expect(before.length).toBeGreaterThan(100);
    expect(after.filter((c) => !kept.has(signature(c)))).toHaveLength(1);
  });
});

describe('chunk boundaries and margins', () => {
  it('starts every chunk after the first at a block with no top margin', () => {
    const [, ...rest] = chunkBlocks(blocks);
    expect(rest.every((c) => FLUSH_TOP.has(c.blocks[0].tag!))).toBe(true);
  });

  it('matches the stylesheet: the preview gives those elements no top margin', () => {
    const css = readFileSync(fileURLToPath(new URL('../../App.css', import.meta.url)), 'utf8');
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({ selector, body }));
    const flushRules = rules.filter(({ selector }) =>
      selector.split(',').some((s) => s.includes('.markdown-preview') && FLUSH_TOP.has(s.trim().split(/\s+/).pop()!)),
    );
    expect(flushRules.length).toBeGreaterThanOrEqual(FLUSH_TOP.size);
    for (const { selector, body } of flushRules) {
      expect(body, selector.trim()).not.toMatch(/margin(-top|-block|-block-start)?\s*:/);
    }
  });
});
