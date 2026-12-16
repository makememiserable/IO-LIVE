import type { Locale } from "./constants";

/** Picks the English or Traditional Chinese column of a bilingual record. */
export function pick(locale: string, en: string, zh: string): string;
export function pick(locale: string, en: string | null, zh: string | null): string | null;
export function pick(locale: string, en: string | null, zh: string | null) {
  return (locale as Locale) === "zh-TW" ? zh : en;
}

/** Formats a scenario offset in minutes as T+HH:MM. */
export function formatOffset(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `T+${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
