// Usage: node scripts/check-pwa.mjs <web|tauri> [dist]. Run after `vite build` or `vite build --mode tauri`.
// The web build must work offline after one visit; the desktop build must carry no service worker at all.
// Neither ships a web app manifest: the site stays a website, and the desktop app is the installable one.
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
  if (!/<meta[^>]*name="theme-color"/.test(html)) failures.push('index.html has no theme-color');

  if (failures.length === 0) {
    const precached = new Set([...read('sw.js').matchAll(/url:"([^"]+)"/g)].map((m) => m[1]));
    const expected = ['index.html', 'theme-init.js', ...scripts.filter((f) => !RUNTIME_ONLY.test(f))];
    expected.push(...readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.css')).map((f) => `assets/${f}`));
    for (const file of expected) {
      if (!precached.has(file)) failures.push(`${file} is not precached`);
    }
  }
} else {
  if (existsSync(join(dist, 'sw.js'))) failures.push('sw.js is in the desktop build');
  if (readdirSync(dist).some((f) => /^workbox-.*\.js$/.test(f))) failures.push('a workbox runtime is in the desktop build');
  for (const file of scripts) {
    if (/\bserviceWorker\b|workbox/.test(read(file))) failures.push(`${file} references a service worker`);
  }
}

if (readdirSync(dist).some((f) => /\.webmanifest$/.test(f))) failures.push('a web app manifest is in the build');
if (/rel="manifest"/.test(html)) failures.push('index.html links a manifest');

if (failures.length) {
  console.error(`check-pwa (${target}):`);
  console.error(failures.map((f) => `  ${f}`).join('\n'));
  process.exit(1);
}
console.log(
  target === 'web'
    ? 'check-pwa: sw.js precaches the app shell and every editor chunk; no manifest is emitted.'
    : 'check-pwa: the desktop build has no service worker, workbox or manifest.',
);
