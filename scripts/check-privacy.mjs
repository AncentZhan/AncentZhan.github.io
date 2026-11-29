// 建置後掃 dist/：電話、明文 Email、身分證號一律不得出現在公開網站。
// 本機與 GitHub Actions 都會跑；有命中就 exit 1，部署會停下來。
// 規則刻意寫成通用樣式：這個檔案本身也會公開，不能含有任何真實的個資片段。
// （針對個人資料的精準檢查在私有 repo 的 export_site.py。）
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TEXT = new Set(['.html', '.js', '.css', '.json', '.xml', '.txt', '.svg', '.webmanifest']);
const RULES = [
  [/\+?86[\s-]?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/, '內地手機號碼'],
  [/\+?852[\s-]?\d{4}[\s-]?\d{4}/, '香港電話'],
  // 任何明文 Email（網站的 Email 只以編碼片段存放，點擊才組回）
  [/[\w.+-]+@[\w-]+(\.[\w-]+)*\.(com|net|org|edu|cn|hk|io|me)\b/i, '明文 Email'],
  [/\b[A-Z]{1,2}\d{6}\(?[0-9A]\)?/, '身分證號樣式'],
];

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const hits = [];
for (const file of walk(DIST)) {
  if (!TEXT.has(extname(file))) continue;
  const body = readFileSync(file, 'utf8');
  for (const [rx, why] of RULES) {
    const m = body.match(rx);
    if (m) hits.push(`${why}: ${m[0]}  (${file})`);
  }
}

if (hits.length) {
  console.error('✗ dist/ 含有不得公開的資訊：');
  hits.forEach((h) => console.error('  - ' + h));
  process.exit(1);
}
console.log('✓ 個資掃描通過');
