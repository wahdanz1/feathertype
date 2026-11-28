// Usage: node scripts/check-pwa.mjs <web|tauri> [dist]. Run after `vite build` or `vite build --mode tauri`.
// The web build must work offline after one visit; the desktop build must carry no service worker at all.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const target = process.argv[2];
const dist = process.argv[3] ?? 'dist';
if (target !== 'web' && target !== 'tauri') {
  console.error('check-pwa: pass "web" or "tauri".');
  process.exit(1);
}

// Cached on first use instead of precached: see vite.config.ts.
const RUNTIME_ONLY = /^assets\/(mammoth|docx)-/;

const failures = [];
const read = (file) => readFileSync(join(dist, file), 'utf8');
const html = read('index.html');
const scripts = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js')).map((f) => `assets/${f}`);

if (target === 'web') {
  if (!existsSync(join(dist, 'sw.js'))) failures.push('sw.js is missing');
  if (!/<link[^>]*rel="manifest"[^>]*href="\/manifest\.webmanifest"/.test(html)) failures.push('index.html has no manifest link');
  if (!/<meta[^>]*name="theme-color"/.test(html)) failures.push('index.html has no theme-color');

  let manifest = null;
  try {
    manifest = JSON.parse(read('manifest.webmanifest'));
  } catch {
    failures.push('manifest.webmanifest is missing or not JSON');
  }
  if (manifest) {
    for (const key of ['name', 'short_name', 'start_url', 'display', 'theme_color', 'background_color']) {
      if (!manifest[key]) failures.push(`manifest has no ${key}`);
    }
    const sizes = (manifest.icons ?? []).map((icon) => icon.sizes);
    for (const size of ['192x192', '512x512']) {
      if (!sizes.includes(size)) failures.push(`manifest has no ${size} icon`);
    }
    for (const icon of manifest.icons ?? []) {
      if (!existsSync(join(dist, icon.src))) failures.push(`manifest icon ${icon.src} is not in the build`);
    }
  }

  if (failures.length === 0) {
    const precached = new Set([...read('sw.js').matchAll(/url:"([^"]+)"/g)].map((m) => m[1]));
    const expected = ['index.html', 'theme-init.js', ...scripts.filter((f) => !RUNTIME_ONLY.test(f))];
    expected.push(...readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.css')).map((f) => `assets/${f}`));
    for (const file of expected) {
      if (!precached.has(file)) failures.push(`${file} is not precached`);
    }
  }
} else {
  for (const file of ['sw.js', 'manifest.webmanifest']) {
    if (existsSync(join(dist, file))) failures.push(`${file} is in the desktop build`);
  }
  if (readdirSync(dist).some((f) => /^workbox-.*\.js$/.test(f))) failures.push('a workbox runtime is in the desktop build');
  if (/rel="manifest"/.test(html)) failures.push('index.html links a manifest');
  for (const file of scripts) {
    if (/\bserviceWorker\b|workbox/.test(read(file))) failures.push(`${file} references a service worker`);
  }
}

if (failures.length) {
  console.error(`check-pwa (${target}):`);
  console.error(failures.map((f) => `  ${f}`).join('\n'));
  process.exit(1);
}
console.log(
  target === 'web'
    ? 'check-pwa: sw.js precaches the app shell and every editor chunk; manifest and icons are in place.'
    : 'check-pwa: the desktop build has no service worker, workbox or manifest.',
);
