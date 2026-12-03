"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { useTranslations } from "next-intl";
import type { BugSeverity, BugStatus } from "../types";

const STATUS_VARIANTS: Record<BugStatus, BadgeProps["variant"]> = {
  OPEN: "danger",
  IN_PROGRESS: "info",
  FIXED: "warning",
  VERIFIED: "success",
  REOPENED: "danger",
  WONT_FIX: "neutral",
  CLOSED: "neutral",
};

const SEVERITY_VARIANTS: Record<BugSeverity, BadgeProps["variant"]> = {
  BLOCKER: "danger",
  CRITICAL: "danger",
  MAJOR: "warning",
  MINOR: "info",
  TRIVIAL: "neutral",
};

export function BugStatusBadge({ status }: { status: BugStatus }) {
  const tCommon = useTranslations("common");
  return <Badge variant={STATUS_VARIANTS[status]}>{tCommon(`enums.bugStatus.${status}`)}</Badge>;
}

export function BugSeverityBadge({ severity }: { severity: BugSeverity }) {
  const tCommon = useTranslations("common");
  return (
    <Badge variant={SEVERITY_VARIANTS[severity]}>{tCommon(`enums.bugSeverity.${severity}`)}</Badge>
  );
}
