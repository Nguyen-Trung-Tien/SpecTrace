"use client";

import { type AppLocale, LOCALE_COOKIE } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const t = useTranslations("common");

  const setLocale = (nextLocale: AppLocale) => {
    if (nextLocale === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${nextLocale}; Path=/; Max-Age=31536000; SameSite=Lax`;
    router.refresh();
  };

  return (
    <fieldset
      aria-label={t("languageSwitcher")}
      className={cn(
        "inline-flex h-7 items-center rounded-md border border-border-subtle bg-surface p-0.5 text-[11px] font-medium",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={cn(
          "rounded px-1.5 py-0.5 transition-colors",
          locale === "en"
            ? "bg-accent text-white"
            : "text-secondary hover:bg-hover hover:text-primary",
        )}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale("vi")}
        className={cn(
          "rounded px-1.5 py-0.5 transition-colors",
          locale === "vi"
            ? "bg-accent text-white"
            : "text-secondary hover:bg-hover hover:text-primary",
        )}
      >
        VI
      </button>
    </fieldset>
  );
}
