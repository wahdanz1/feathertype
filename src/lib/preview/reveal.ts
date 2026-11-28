import type { PreviewBlock } from './parse';

export interface BlockChunk {
  key: string;
  blocks: PreviewBlock[];
}

/**
 * Elements the preview styles with no top margin. A chunk is a contained box that keeps its children's margins
 * in, so chunks start only at these: the gap between chunks then equals what margin collapsing gave before.
 */
export const FLUSH_TOP = new Set(['p', 'ul', 'ol']);

const CHUNK_SPREAD = 16;
const MAX_CHUNK = 64;

/**
 * Groups blocks into the preview's chunks: each one skips layout and paint while off-screen, and React
 * compares a few hundred chunks per render instead of every block. Boundaries follow block content,
 * not position, so inserting a block re-renders only the chunks around it.
 */
export function chunkBlocks(blocks: readonly PreviewBlock[]): BlockChunk[] {
  const chunks: BlockChunk[] = [];
  let current: PreviewBlock[] = [];
  for (const block of blocks) {
    const canStart = block.tag !== null && FLUSH_TOP.has(block.tag);
    if (current.length && canStart && (block.hash % CHUNK_SPREAD === 0 || current.length >= MAX_CHUNK)) {
      chunks.push({ key: current[0].key, blocks: current });
      current = [];
    }
    current.push(block);
  }
  if (current.length) chunks.push({ key: current[0].key, blocks: current });
  return chunks;
}

/** Node count mounted per step: well under a frame, so typing never waits on the preview. */
export const REVEAL_BUDGET = 1000;

/**
 * The next set of blocks to show on the way to `target`. Blocks already on screen are free;
 * new ones are taken in order until the budget runs out. Returns `target` itself once it all fits.
 */
export function revealStep(
  shown: readonly PreviewBlock[],
  target: PreviewBlock[],
  budget = REVEAL_BUDGET,
): PreviewBlock[] {
  // Revealing extends the shown prefix, so skip it instead of hashing every shown key on each step.
  let start = 0;
  while (start < shown.length && start < target.length && shown[start].key === target[start].key) start++;
  const onScreen = new Set(shown.slice(start).map((block) => block.key));
  let spent = 0;
  for (let i = start; i < target.length; i++) {
    if (onScreen.has(target[i].key)) continue;
    if (spent > 0 && spent + target[i].weight > budget) {
      // Blocks already on screen stay mounted; only the new ones that did not fit wait for the next step.
      return [...target.slice(0, i), ...target.slice(i).filter((block) => onScreen.has(block.key))];
    }
    spent += target[i].weight;
  }
  return target;
}
