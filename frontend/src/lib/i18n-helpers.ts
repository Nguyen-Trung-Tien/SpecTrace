"use client";

import { ApiClientError } from "@/lib/api-client";
import type { NotificationItem, SseEventPayload } from "@spectrace/shared";
import { useFormatter, useTranslations } from "next-intl";
import type { ZodIssue } from "zod";

export function useTranslateError() {
  const tErrors = useTranslations("errors");

  return (err: unknown, fallback?: string): string => {
    if (err instanceof ApiClientError) {
      try {
        return tErrors(err.code as Parameters<typeof tErrors>[0]);
      } catch {
        return err.message || fallback || tErrors("COMMON_INTERNAL_ERROR");
      }
    }
    if (err instanceof Error && err.message) {
      return fallback ?? err.message;
    }
    return fallback ?? tErrors("COMMON_INTERNAL_ERROR");
  };
}

export function useTranslateZodIssue() {
  const tVal = useTranslations("validation");

  return (issue: ZodIssue | undefined): string => {
    if (!issue) return tVal("invalidFormat");
    if (issue.code === "too_small") {
      if (issue.minimum === 1) return tVal("required");
      return tVal("tooShort", { min: Number(issue.minimum) });
    }
    if (issue.code === "too_big") {
      return tVal("tooLong", { max: Number(issue.maximum) });
    }
    if (issue.code === "invalid_string" && issue.validation === "email") {
      return tVal("invalidEmail");
    }
    return tVal("invalidFormat");
  };
}

export function useTranslateNotification() {
  const tNotif = useTranslations("notifications");

  const formatNotificationTitle = (
    item: Pick<NotificationItem, "type" | "title" | "metadata">,
  ): string => {
    const meta = item.metadata;
    if (!meta) return item.title;

    try {
      switch (item.type) {
        case "IMPACT_NEEDS_REVIEW":
          return tNotif("types.IMPACT_NEEDS_REVIEW", {
            entityCode: String(meta.entityCode ?? ""),
            version: Number(meta.version ?? 1),
            count: Number(meta.count ?? 0),
          });
        case "TEST_CASE_REVIEWED":
          return tNotif("types.TEST_CASE_REVIEWED", {
            entityCode: String(meta.entityCode ?? ""),
          });
        case "TEST_RUN_COMPLETED":
          return tNotif("types.TEST_RUN_COMPLETED", {
            entityCode: String(meta.entityCode ?? ""),
            name: String(meta.name ?? ""),
            status: String(meta.status ?? ""),
          });
        case "BUG_CREATED":
          return tNotif("types.BUG_CREATED", {
            entityCode: String(meta.entityCode ?? ""),
            title: String(meta.title ?? ""),
          });
        case "BUG_ASSIGNED":
          return tNotif("types.BUG_ASSIGNED", {
            entityCode: String(meta.entityCode ?? ""),
            title: String(meta.title ?? ""),
          });
        case "BUG_STATUS_CHANGED":
          return tNotif("types.BUG_STATUS_CHANGED", {
            entityCode: String(meta.entityCode ?? ""),
            status: String(meta.status ?? ""),
          });
        case "MEMBER_ADDED":
          return tNotif("types.MEMBER_ADDED", {
            role: String(meta.role ?? ""),
          });
        default:
          return item.title;
      }
    } catch {
      return item.title;
    }
  };

  const formatSseMessage = (payload: SseEventPayload): string => {
    const meta = payload.metadata;
    if (!meta) return payload.message;

    try {
      switch (payload.type) {
        case "requirement.updated_impact":
          return tNotif("sse.requirement_updated_impact", {
            entityCode: String(meta.entityCode ?? payload.entityCode ?? ""),
            version: Number(meta.version ?? 1),
            count: Number(meta.count ?? 0),
          });
        case "testcase.reviewed":
          return tNotif("sse.testcase_reviewed", {
            entityCode: String(meta.entityCode ?? payload.entityCode ?? ""),
          });
        case "testrun.updated":
          return tNotif("sse.testrun_updated", {
            entityCode: String(meta.entityCode ?? payload.entityCode ?? ""),
          });
        case "bug.created":
          return tNotif("sse.bug_created", {
            entityCode: String(meta.entityCode ?? payload.entityCode ?? ""),
            title: String(meta.title ?? ""),
          });
        case "bug.status_changed":
          return tNotif("sse.bug_status_changed", {
            entityCode: String(meta.entityCode ?? payload.entityCode ?? ""),
            status: String(meta.status ?? ""),
          });
        case "member.updated":
          return tNotif("sse.member_updated", {
            fullName: String(meta.fullName ?? ""),
            role: String(meta.role ?? ""),
          });
        default:
          return payload.message;
      }
    } catch {
      return payload.message;
    }
  };

  return { formatNotificationTitle, formatSseMessage };
}

export function useFormattedDate() {
  const format = useFormatter();

  return {
    dateTime: (isoOrDate: string | Date) =>
      format.dateTime(typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    dateOnly: (isoOrDate: string | Date) =>
      format.dateTime(typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate, {
        dateStyle: "medium",
      }),
  };
}
