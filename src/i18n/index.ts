import { en } from "./en";
import { zhCN } from "./zh-CN";

export const locales = { "zh-CN": zhCN, en } as const;
export type Locale = keyof typeof locales;
export const defaultLocale: Locale = "zh-CN";
export function getMessages(locale?: string) { return locales[locale as Locale] || locales[defaultLocale]; }
export function formatLocaleDate(date: Date | string, locale?: string) { return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "zh-CN", { dateStyle: "long" }).format(new Date(date)); }
