// Build the same offline document for static hosting, local preview, tests and the APK.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const source = name => readFileSync(join(root, 'src', name), 'utf8').replaceAll('\r\n', '\n');

export function webVersion() {
  const version = readFileSync(join(root, 'version.txt'), 'utf8').trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid web/version.txt');
  return version;
}

export function renderPage(name = 'index.html') {
  if (name !== 'index.html' && name !== 'sw.js') throw new Error('Unknown template: ' + name);
  const html = source(name)
    .replace(/^@@((?:views|scripts|styles)\/[a-z-]+\.(?:html|js|css))@@$/gm,
      (_, file) => source(file).replace(/\n$/, ''))
    .replaceAll('@@VERSION@@', webVersion());
  if (html.includes('@@')) throw new Error('Unresolved include in ' + name);
  return html;
}

export const sharedAssets = ['manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'category-toy.png'];
export const webFiles = ['index.html', 'sw.js', ...sharedAssets];

export function readAsset(name) {
  if (name === 'index.html' || name === 'sw.js') return Buffer.from(renderPage(name));
  if (!sharedAssets.includes(name)) throw new Error('Unknown asset: ' + name);
  return readFileSync(join(root, name));
}
