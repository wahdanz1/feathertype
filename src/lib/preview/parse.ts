import type { Nodes, Root, RootContent } from 'hast';
import { urlAttributes } from 'html-url-attributes';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

/** One top-level element of the rendered document, with the whitespace that follows it. */
export interface PreviewBlock {
  /** Same content, same key: React reuses the block's DOM across renders. */
  key: string;
  hash: number;
  /** Node count, the cost of mounting the block. */
  weight: number;
  /** JSON of the block's hast nodes. */
  json: string;
  /** Tag of the first element, or null for a block of text. */
  tag: string | null;
}

// The same pipeline and options react-markdown uses, so the preview renders as it did with it.
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype, { allowDangerousHtml: true });

const safeProtocol = /^(https?|ircs?|mailto|xmpp)$/i;

// react-markdown's defaultUrlTransform.
export function safeUrl(value: string): string {
  const colon = value.indexOf(':');
  const questionMark = value.indexOf('?');
  const numberSign = value.indexOf('#');
  const slash = value.indexOf('/');
  if (
    colon === -1 ||
    (slash !== -1 && colon > slash) ||
    (questionMark !== -1 && colon > questionMark) ||
    (numberSign !== -1 && colon > numberSign) ||
    safeProtocol.test(value.slice(0, colon))
  ) {
    return value;
  }
  return '';
}

// Word imports embed their pictures as data URIs; an <img> can't run script, so these are safe to keep there.
const dataImage = /^data:image\/[a-z0-9.+-]+[;,]/i;

function safeAttribute(tagName: string, name: string, value: string): string {
  if (tagName === 'img' && name === 'src' && dataImage.test(value)) return value;
  return safeUrl(value);
}

/** Applies react-markdown's defaults (raw HTML shown as text, unsafe URLs emptied) and returns the node count. */
function clean(node: Nodes): number {
  delete node.position;
  let count = 1;
  if (node.type === 'element') {
    for (const name in urlAttributes) {
      if (!Object.prototype.hasOwnProperty.call(node.properties, name)) continue;
      const tags = urlAttributes[name];
      if (tags === null || tags.includes(node.tagName)) {
        node.properties[name] = safeAttribute(node.tagName, name, String(node.properties[name] || ''));
      }
    }
  }
  if ('children' in node) {
    const children = node.children as Nodes[];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.type === 'raw') children[i] = { type: 'text', value: child.value };
      count += clean(children[i]);
    }
  }
  return count;
}

// cyrb53: a fast 53-bit string hash.
function hashString(value: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

const isWhitespace = (node: RootContent) => node.type === 'text' && node.value.trim() === '';

export function parseBlocks(markdown: string): PreviewBlock[] {
  const tree = processor.runSync(processor.parse(markdown)) as Root;

  const groups: RootContent[][] = [];
  for (const child of tree.children) {
    if (groups.length > 0 && isWhitespace(child)) groups[groups.length - 1].push(child);
    else groups.push([child]);
  }

  const seen = new Map<string, number>();
  return groups.map((nodes) => {
    const root: Root = { type: 'root', children: nodes };
    const weight = clean(root) - 1;
    const json = JSON.stringify(nodes);
    const hash = hashString(json);
    const base = `${hash.toString(36)}.${json.length.toString(36)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const first = nodes[0];
    const tag = first.type === 'element' ? first.tagName : null;
    return { key: n === 1 ? base : `${base}~${n}`, hash, weight, json, tag };
  });
}
