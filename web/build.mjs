/* 轻记账 · 打包（零依赖）
   用法： 仓库根目录运行 node web/build.mjs，或在 web/ 内运行 node build.mjs
   产出： web/dist/ —— 7 个应用文件 + .nojekyll，可用于静态托管 */
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { webFiles, readAsset, webVersion } from './compose.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = dirname(fileURLToPath(import.meta.url));
const DIST = join(DIR, 'dist');

// Resolve all sources before replacing the last good build.
const output = webFiles.map(name => [name, readAsset(name)]);
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
let total = 0;
for (const [f, data] of output) {
  writeFileSync(join(DIST, f), data);
  const kb = data.length / 1024;
  total += kb;
  console.log(`  ✓ ${f.padEnd(24)} ${kb.toFixed(1)} KB`);
}

/* 让 GitHub Pages 跳过 Jekyll 处理：更快，也免得被模板语法误伤 */
writeFileSync(join(DIST, '.nojekyll'), '');

console.log(`\n✓ ${webVersion()} · dist/ 已生成，共 ${webFiles.length + 1} 个文件、${total.toFixed(1)} KB\n`);
console.log('接下来：');
console.log('  · GitHub Pages   → Settings / Pages / Source 选择 GitHub Actions → 运行 Web 发布工作流');
console.log('  · Cloudflare Pages 或 Netlify Drop → 直接把 dist 文件夹拖进去');
console.log('  · 拿到 https:// 地址后用手机打开 → 浏览器菜单「安装应用」\n');
