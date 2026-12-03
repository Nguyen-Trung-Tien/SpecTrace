"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslateError } from "@/lib/i18n-helpers";
import { AlertTriangle, Bug, CheckCircle2, FileCheck2, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDashboardMetrics } from "../hooks/use-traceability";

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-surface)",
  borderColor: "var(--border-strong)",
  color: "var(--text-primary)",
  borderRadius: "0.5rem",
  fontSize: "12px",
};

export function DashboardView({ projectId }: { projectId: string }) {
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const { data, isLoading, isError, error } = useDashboardMetrics(projectId);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {["kpi-1", "kpi-2", "kpi-3", "kpi-4"].map((key) => (
            <div key={key} className="h-28 animate-pulse rounded-lg bg-elevated" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-lg bg-elevated" />
          <div className="h-72 animate-pulse rounded-lg bg-elevated" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-lg border border-danger/40 bg-danger-bg p-4 text-sm text-danger">
        {translateError(error)}
      </div>
    );
  }

  const { kpis, coverageByPriority, executionTrend, bugsBySeverity } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-primary">{t("title")}</h1>
          <p className="text-xs text-secondary">{t("subtitle")}</p>
        </div>
        <Link
          href={`/projects/${projectId}/traceability`}
          className="inline-flex h-8 items-center rounded-md border border-border-subtle bg-surface px-3 text-xs font-medium text-primary transition-colors hover:bg-hover"
        >
          {t("viewMatrix")} →
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-secondary">
              {t("testCoverage")}
            </CardTitle>
            <FileCheck2 className="h-4 w-4 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-bold text-primary">{kpis.coveragePercent}%</div>
            <p className="mt-1 text-xs text-muted">
              {kpis.coveredRequirements} / {kpis.targetRequirements} ({kpis.totalRequirements})
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-secondary">{t("passRate")}</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-bold text-primary">
              {kpis.latestRunPassRate !== null ? `${kpis.latestRunPassRate}%` : "—"}
            </div>
            <p className="mt-1 text-xs text-muted">
              {kpis.latestRunCode ? kpis.latestRunCode : tCommon("none")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-secondary">
              {t("needsReviewCount")}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-bold text-primary">
              {kpis.needsReviewTestCases}
            </div>
            <p className="mt-1 text-xs text-muted">/ {kpis.totalTestCases}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-secondary">
              {t("openBugsCount")}
            </CardTitle>
            <Bug className="h-4 w-4 text-danger" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-primary">
                {kpis.openBugsCount}
              </span>
              {kpis.criticalOrBlockerBugsCount > 0 && (
                <Badge variant="danger" className="gap-1 font-mono text-[10px]">
                  <ShieldAlert className="h-3 w-3" />
                  {kpis.criticalOrBlockerBugsCount}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">OPEN, IN_PROGRESS, REOPENED, FIXED</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">{t("passRate")}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {mounted && executionTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={executionTrend}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="runCode"
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    stroke="var(--border-subtle)"
                  />
                  <YAxis
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    stroke="var(--border-subtle)"
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="pass"
                    name={tCommon("enums.testResultStatus.PASS")}
                    stackId="a"
                    fill="var(--status-success)"
                  />
                  <Bar
                    dataKey="fail"
                    name={tCommon("enums.testResultStatus.FAIL")}
                    stackId="a"
                    fill="var(--status-danger)"
                  />
                  <Bar
                    dataKey="blocked"
                    name={tCommon("enums.testResultStatus.BLOCKED")}
                    stackId="a"
                    fill="var(--status-blocked)"
                  />
                  <Bar
                    dataKey="untested"
                    name={tCommon("enums.testResultStatus.UNTESTED")}
                    stackId="a"
                    fill="var(--status-neutral)"
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted">
                {tCommon("none")}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">{t("bugsBySeverity")}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={bugsBySeverity}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="severity"
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    stroke="var(--border-subtle)"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    stroke="var(--border-subtle)"
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="openCount"
                    name={tCommon("enums.bugStatus.OPEN")}
                    fill="var(--status-danger)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="totalCount"
                    name={tCommon("all")}
                    fill="var(--accent-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">{t("testCoverage")}</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={coverageByPriority}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis
                  dataKey="priority"
                  tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                  stroke="var(--border-subtle)"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                  stroke="var(--border-subtle)"
                />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="covered" name="Covered" stackId="cov" fill="var(--status-success)" />
                <Bar
                  dataKey="uncovered"
                  name="Uncovered"
                  stackId="cov"
                  fill="var(--status-warning)"
                />
              </BarChart>
            </ResponsiveContainer>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
