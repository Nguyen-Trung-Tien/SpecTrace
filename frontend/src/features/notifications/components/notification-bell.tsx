"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFormattedDate, useTranslateNotification } from "@/lib/i18n-helpers";
import { cn } from "@/lib/utils";
import { Bell, CheckCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "../hooks/use-notifications";

export function NotificationBell({ projectId }: { projectId?: string }) {
  const t = useTranslations("notifications");
  const { formatNotificationTitle } = useTranslateNotification();
  const { dateTime } = useFormattedDate();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useNotifications({ page: 1, limit: 20 });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = data?.items.items ?? [];
  const unreadCount = data?.items.unreadCount ?? 0;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t("title")}
        title={t("title")}
        className="relative"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-[10px] font-semibold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-96 rounded-lg border border-border-strong bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border-subtle px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-primary">{t("title")}</span>
              {unreadCount > 0 && (
                <Badge variant="accent" className="font-mono text-[10px]">
                  {t("unreadCount", { count: unreadCount })}
                </Badge>
              )}
            </div>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                disabled={markAllRead.isPending}
                onClick={() => markAllRead.mutate()}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("markAllRead")}
              </Button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border-subtle">
            {isLoading ? (
              <div className="p-4 text-center text-xs text-muted">{t("loading")}</div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted">{t("empty")}</div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) {
                      markRead.mutate(item.id);
                    }
                    setOpen(false);
                    if (item.link) {
                      router.push(item.link);
                    } else if (projectId) {
                      router.push(`/projects/${projectId}`);
                    }
                  }}
                  className={cn(
                    "flex w-full flex-col gap-1 px-3.5 py-2.5 text-left transition-colors hover:bg-hover",
                    !item.isRead && "bg-accent-subtle/40",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-primary">
                      {formatNotificationTitle(item)}
                    </span>
                    {!item.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span className="font-mono">{item.type}</span>
                    <span>{dateTime(item.createdAt)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
