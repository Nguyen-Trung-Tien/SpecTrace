import { Badge, type BadgeProps } from "@/components/ui/badge";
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
  return <Badge variant={STATUS_VARIANTS[status]}>{status.replace("_", " ")}</Badge>;
}

export function BugSeverityBadge({ severity }: { severity: BugSeverity }) {
  return <Badge variant={SEVERITY_VARIANTS[severity]}>{severity}</Badge>;
}
