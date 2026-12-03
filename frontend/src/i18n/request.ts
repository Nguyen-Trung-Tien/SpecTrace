import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  LOCALE_COOKIE,
  TIMEZONE_COOKIE,
  isSupportedLocale,
  isValidTimeZone,
} from "./config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  const rawTimeZone = cookieStore.get(TIMEZONE_COOKIE)?.value;
  const timeZone = isValidTimeZone(rawTimeZone) ? rawTimeZone : DEFAULT_TIMEZONE;

  const messages = (await import(`../../messages/${locale}.json`)).default;

  return {
    locale,
    timeZone,
    messages,
  };
});
