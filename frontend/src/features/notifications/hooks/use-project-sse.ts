"use client";

import { refreshSessionWithMutex } from "@/lib/api-client";
import { validateFrontendEnv } from "@/lib/env";
import { useTranslateNotification } from "@/lib/i18n-helpers";
import { useAuthStore } from "@/stores/auth.store";
import { fetchEventSource } from "@microsoft/fetch-event-source";
import type { SseEventPayload } from "@spectrace/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { notificationKeys } from "./use-notifications";

class FatalSseError extends Error {}
class RetryableSseError extends Error {}

export function useProjectSse(projectId: string | undefined): void {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { formatSseMessage } = useTranslateNotification();
  const formatSseRef = useRef(formatSseMessage);
  formatSseRef.current = formatSseMessage;
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentUserId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    if (!projectId || !accessToken) {
      return;
    }

    const abortController = new AbortController();
    const baseUrl = validateFrontendEnv().NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
    const url = `${baseUrl}/projects/${projectId}/events`;
    let currentToken = accessToken;

    void fetchEventSource(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${currentToken}`,
      },
      credentials: "include",
      signal: abortController.signal,
      openWhenHidden: false,
      async onopen(response) {
        if (response.ok) {
          void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
          return;
        }
        if (response.status === 401) {
          const nextToken = await refreshSessionWithMutex();
          if (nextToken) {
            currentToken = nextToken;
            void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
            throw new RetryableSseError("Token refreshed");
          }
          throw new FatalSseError("Session expired");
        }
        if (response.status === 403 || response.status === 404 || response.status === 429) {
          throw new FatalSseError(`SSE connection rejected (${response.status})`);
        }
        throw new RetryableSseError(`Transient SSE error (${response.status})`);
      },
      onmessage(msg) {
        if (!msg.data) {
          return;
        }

        let payload: SseEventPayload;
        try {
          payload = JSON.parse(msg.data) as SseEventPayload;
        } catch {
          return;
        }

        void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
        void queryClient.invalidateQueries({ queryKey: ["traceability", projectId] });
        void queryClient.invalidateQueries({ queryKey: ["dashboard", projectId] });
        void queryClient.invalidateQueries({ queryKey: ["audit-logs", projectId] });

        if (payload.type === "requirement.updated_impact") {
          void queryClient.invalidateQueries({ queryKey: ["requirements", projectId] });
          void queryClient.invalidateQueries({ queryKey: ["test-cases", projectId] });
        } else if (payload.type === "testcase.reviewed") {
          void queryClient.invalidateQueries({ queryKey: ["test-cases", projectId] });
          void queryClient.invalidateQueries({ queryKey: ["requirements", projectId] });
        } else if (payload.type === "testrun.updated") {
          void queryClient.invalidateQueries({ queryKey: ["test-runs", projectId] });
        } else if (payload.type === "bug.created" || payload.type === "bug.status_changed") {
          void queryClient.invalidateQueries({ queryKey: ["bugs", projectId] });
        } else if (payload.type === "member.updated") {
          void queryClient.invalidateQueries({ queryKey: ["projects"] });
        }

        if (
          currentUserId &&
          payload.actorId !== currentUserId &&
          payload.recipientUserIds.includes(currentUserId)
        ) {
          const targetLink = payload.link;
          toast.info(formatSseRef.current(payload), {
            action: targetLink
              ? {
                  label: "→",
                  onClick: () => router.push(targetLink),
                }
              : undefined,
          });
        }
      },
      onerror(err) {
        if (err instanceof FatalSseError || abortController.signal.aborted) {
          throw err;
        }
        return 3_000;
      },
    }).catch(() => {
      // Fatal or aborted SSE stream ends cleanly
    });

    return () => {
      abortController.abort();
    };
  }, [projectId, accessToken, currentUserId, queryClient, router]);
}
