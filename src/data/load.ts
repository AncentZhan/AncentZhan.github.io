import en from './profile.en.json';
import zh from './profile.zh-hant.json';
import type { Lang } from '../i18n/ui';

export type Profile = typeof en;

const profiles: Record<Lang, Profile> = { en, 'zh-hant': zh as Profile };
export const getProfile = (lang: Lang): Profile => profiles[lang];

/** '2022-07' → '2022.07'；'now' → 「至今」之類的字 */
export const fmtDate = (d: string, present: string) => (d === 'now' ? present : d.replace('-', '.'));
