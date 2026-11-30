// 建置後掃 dist/：電話、身分證號一律不得出現在公開網站；Email 只允許 src/data 裡公開的那一個。
// 本機與 GitHub Actions 都會跑；有命中就 exit 1，部署會停下來。
// 規則刻意寫成通用樣式：這個檔案本身也會公開，不能含有任何真實的個資片段。
// （針對個人資料的精準檢查在私有 repo 的 export_site.py。）
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
// 公開的 Email 由私有 repo 稽核後寫進 profile.en.json（links.email）；其他任何 Email 都要擋
const PROFILE = JSON.parse(readFileSync(fileURLToPath(new URL('../src/data/profile.en.json', import.meta.url)), 'utf8'));
const ALLOWED = new Set([PROFILE.links?.email].filter(Boolean).map((e) => e.toLowerCase()));
const TEXT = new Set(['.html', '.js', '.css', '.json', '.xml', '.txt', '.svg', '.webmanifest']);
const RULES = [
  [/\+?86[\s-]?1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/, '內地手機號碼'],
  [/\+?852[\s-]?\d{4}[\s-]?\d{4}/, '香港電話'],
  // 明文 Email：只允許 ALLOWED 裡公開的那一個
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
    const g = rx.flags.includes('g') ? rx : new RegExp(rx.source, rx.flags + 'g');
    for (const m of body.matchAll(g)) {
      if (why === '明文 Email' && ALLOWED.has(m[0].toLowerCase())) continue;
      hits.push(`${why}: ${m[0]}  (${file})`);
      break;
    }
  }
}

if (hits.length) {
  console.error('✗ dist/ 含有不得公開的資訊：');
  hits.forEach((h) => console.error('  - ' + h));
  process.exit(1);
}
console.log('✓ 個資掃描通過');
