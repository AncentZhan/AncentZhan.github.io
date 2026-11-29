// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages 使用者站：repo AncentZhan/AncentZhan.github.io，base 為根目錄。
// canonical、OG、hreflang 都用這個網址（Pages 網域一律小寫）。
const SITE = process.env.SITE_URL ?? 'https://ancentzhan.github.io';

export default defineConfig({
  site: SITE,
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'zh-hant'],
    routing: { prefixDefaultLocale: false },
  },
  build: { inlineStylesheets: 'auto' },
});
