export const SUPPORTED_LOCALES = ["en", "vi"] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "en";
export const LOCALE_COOKIE = "NEXT_LOCALE";
export const TIMEZONE_COOKIE = "NEXT_TIMEZONE";
export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

export function isSupportedLocale(value: string | undefined | null): value is AppLocale {
  return value === "en" || value === "vi";
}

export function isValidTimeZone(tz: string | undefined | null): tz is string {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
