import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function NotFoundPage() {
  const t = await getTranslations("common");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border-subtle bg-surface p-6 text-center">
        <p className="font-mono text-xs font-medium text-muted">404</p>
        <h1 className="mt-2 text-lg font-semibold text-primary">{t("notFoundTitle")}</h1>
        <p className="mt-1.5 text-sm text-secondary">{t("notFoundDescription")}</p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center justify-center rounded-md border border-border-subtle bg-elevated px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-hover"
        >
          {t("backToHome")}
        </Link>
      </div>
    </main>
  );
}
