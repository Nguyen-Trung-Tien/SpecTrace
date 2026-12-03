import { AppShell } from "@/components/layout/app-shell";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function ProjectDashboardNotFound() {
  const [tCommon, tNav] = await Promise.all([getTranslations("common"), getTranslations("nav")]);
  return (
    <AppShell breadcrumb={tNav("dashboard")}>
      <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center">
        <h2 className="text-base font-semibold text-primary">{tCommon("notFoundTitle")}</h2>
        <Link href="/projects" className="mt-3 inline-block text-xs text-accent hover:underline">
          {tCommon("backToProjects")}
        </Link>
      </div>
    </AppShell>
  );
}
