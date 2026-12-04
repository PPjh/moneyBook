/* 轻记账 · 打包（零依赖）
   用法： 仓库根目录运行 node web/build.mjs，或在 web/ 内运行 node build.mjs
   产出： web/dist/ —— 7 个应用文件 + .nojekyll，可用于静态托管 */
import { mkdirSync, copyFileSync, writeFileSync, rmSync, existsSync, statSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = dirname(fileURLToPath(import.meta.url));
const DIST = join(DIR, 'dist');

/* 部署只需要这些；check.mjs / serve.mjs / 截图 / README 都不用上传 */
const FILES = [
  'index.html',
  'manifest.json',
  'sw.js',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'category-toy.png'
];

// 先验证输入再更新生成目录，缺少文件时保留上一次打包结果。
for (const f of FILES) {
  if (!existsSync(join(DIR, f))) { console.error('✗ 缺少文件：' + f); process.exit(1); }
}
const appVersion = readFileSync(join(DIR, 'index.html'), 'utf8').match(/var APP_VERSION = '([^']+)'/);
const swVersion = readFileSync(join(DIR, 'sw.js'), 'utf8').match(/const VERSION = CACHE_PREFIX \+ '([^']+)'/);
if (!appVersion || !swVersion || appVersion[1] !== swVersion[1]) {
  console.error('✗ 应用版本与离线缓存版本不一致，请同步后重试'); process.exit(1);
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

let total = 0;
for (const f of FILES) {
  const src = join(DIR, f);
  if (!existsSync(src)) { console.error('✗ 缺少文件：' + f); process.exit(1); }
  copyFileSync(src, join(DIST, f));
  const kb = statSync(src).size / 1024;
  total += kb;
  console.log(`  ✓ ${f.padEnd(24)} ${kb.toFixed(1)} KB`);
}

/* 让 GitHub Pages 跳过 Jekyll 处理：更快，也免得被模板语法误伤 */
writeFileSync(join(DIST, '.nojekyll'), '');

console.log(`\n✓ ${appVersion[1]} · dist/ 已生成，共 ${FILES.length + 1} 个文件、${total.toFixed(1)} KB\n`);
console.log('接下来：');
console.log('  · GitHub Pages   → Settings / Pages / Source 选择 GitHub Actions → 运行 Web 发布工作流');
console.log('  · Cloudflare Pages 或 Netlify Drop → 直接把 dist 文件夹拖进去');
console.log('  · 拿到 https:// 地址后用手机打开 → 浏览器菜单「安装应用」\n');
