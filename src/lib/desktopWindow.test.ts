import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('desktop window startup', () => {
  // Hidden until the page has loaded and themed itself; without the show call the app would never appear.
  it('starts hidden and is shown once the page has loaded', () => {
    const [main] = JSON.parse(read('../../src-tauri/tauri.conf.json')).app.windows;
    expect(main.visible).toBe(false);
    expect(read('../../src-tauri/src/lib.rs')).toMatch(/PageLoadEvent::Finished[\s\S]*?\.window\(\)\.show\(\)/);
  });
});
