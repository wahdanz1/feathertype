import { describe, expect, it } from 'vitest';
import { parseBlocks } from './parse';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function attribute(markdown: string, name: 'src' | 'href'): unknown {
  const json = parseBlocks(markdown).map((block) => block.json).join('');
  const match = new RegExp(`"${name}":("[^"]*")`).exec(json);
  return match ? JSON.parse(match[1]) : undefined;
}

describe('parseBlocks URL handling', () => {
  it('keeps data:image sources on images, as Word imports embed them', () => {
    expect(attribute(`![chart](${PNG})`, 'src')).toBe(PNG);
  });

  it('still empties data: URLs on links', () => {
    expect(attribute(`[open](${PNG})`, 'href')).toBe('');
  });

  it('still empties non-image data: and script URLs on images', () => {
    expect(attribute('![x](data:text/html,<script>alert(1)</script>)', 'src')).toBe('');
    expect(attribute('![x](javascript:alert(1))', 'src')).toBe('');
  });

  it('leaves ordinary image URLs alone', () => {
    expect(attribute('![x](https://example.com/a.png)', 'src')).toBe('https://example.com/a.png');
  });
});
