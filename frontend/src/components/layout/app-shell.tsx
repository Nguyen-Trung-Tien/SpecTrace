"use client";

import { useTheme } from "@/components/providers/app-providers";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { useProjectSse } from "@/features/notifications/hooks/use-project-sse";
import { CommandPalette } from "@/features/search/components/command-palette";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import type { ProjectSummary } from "@spectrace/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bug,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Moon,
  Play,
  Search,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

interface AppShellProps {
  children: ReactNode;
  breadcrumb?: string;
}

const PROJECT_NAV_ITEMS = [
  { key: "dashboard", icon: LayoutDashboard, segment: "" },
  { key: "requirements", icon: FileText, segment: "requirements" },
  { key: "testCases", icon: CheckSquare, segment: "test-cases" },
  { key: "testRuns", icon: Play, segment: "test-runs" },
  { key: "bugs", icon: Bug, segment: "bugs" },
  { key: "traceability", icon: GitBranch, segment: "traceability" },
  { key: "auditLogs", icon: Activity, segment: "audit-logs" },
] as const;

export function AppShell({ children, breadcrumb }: AppShellProps) {
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ projectId?: string }>();
  const queryClient = useQueryClient();
  const { theme, toggleTheme } = useTheme();
  const { user, isInitialized, clearAuth } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    if (isInitialized && !user) {
      router.replace("/login");
    }
  }, [isInitialized, user, router]);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.get<ProjectSummary[]>("/projects"),
    enabled: Boolean(user),
  });

  const activeProjectId = params?.projectId ?? projects?.[0]?.id;
  const activeProject = projects?.find((p) => p.id === activeProjectId);
  const isAnyAdmin = Boolean(projects?.some((p) => p.myRole === "ADMIN"));

  useProjectSse(activeProjectId);

  const handleLogout = async () => {
    try {
      await apiClient.post("/auth/logout");
    } catch {
      // Clear local session regardless of server response
    } finally {
      clearAuth();
      queryClient.clear();
      router.replace("/login");
    }
  };

  if (!isInitialized || !user) {
    return (
      <div className="flex h-dvh items-center justify-center bg-canvas">
        <div className="h-8 w-40 animate-pulse rounded-md bg-elevated" />
      </div>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas text-primary">
      {/* Sidebar */}
      <aside
        className={cn(
          "flex shrink-0 flex-col border-r border-border-subtle bg-surface transition-all duration-150",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border-subtle px-3">
          {!collapsed && (
            <Link href="/projects" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex h-6 w-6 items-center justify-center rounded bg-accent font-mono text-xs text-white">
                ST
              </span>
              <span className="text-sm">SpecTrace</span>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? tCommon("expandSidebar") : tCommon("collapseSidebar")}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          <Link
            href="/projects"
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
              pathname === "/projects"
                ? "bg-active text-primary"
                : "text-secondary hover:bg-hover hover:text-primary",
            )}
          >
            <FolderKanban className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{tNav("projects")}</span>}
          </Link>

          {isAnyAdmin && (
            <Link
              href="/users"
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                pathname === "/users"
                  ? "bg-active text-primary"
                  : "text-secondary hover:bg-hover hover:text-primary",
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{tNav("users")}</span>}
            </Link>
          )}

          <div className="my-2 border-t border-border-subtle" />

          {PROJECT_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const label = tNav(item.key);
            if (activeProjectId) {
              const href =
                item.segment === ""
                  ? `/projects/${activeProjectId}`
                  : `/projects/${activeProjectId}/${item.segment}`;
              const isActive = item.segment === "" ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={item.key}
                  href={href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-active text-primary"
                      : "text-secondary hover:bg-hover hover:text-primary",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{label}</span>}
                </Link>
              );
            }

            return (
              <div
                key={item.key}
                title={tCommon("selectProjectFirst")}
                className="flex cursor-not-allowed items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted opacity-60"
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{label}</span>}
              </div>
            );
          })}

          {activeProjectId && (
            <Link
              href={`/projects/${activeProjectId}/settings`}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                pathname.includes("/settings")
                  ? "bg-active text-primary"
                  : "text-secondary hover:bg-hover hover:text-primary",
              )}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{tNav("settings")}</span>}
            </Link>
          )}
        </nav>

        <div className="shrink-0 border-t border-border-subtle p-3">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-primary">{user.fullName}</p>
                <p className="truncate text-[11px] text-muted">{user.email}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={handleLogout} title={tCommon("signOut")}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              title={tCommon("signOut")}
              className="mx-auto flex"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar (48px) */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-elevated px-4">
          <div className="flex min-w-0 items-center gap-3">
            {projects && projects.length > 0 && (
              <select
                aria-label={tCommon("switchProject")}
                value={activeProject?.id ?? ""}
                onChange={(e) => {
                  if (e.target.value) {
                    router.push(`/projects/${e.target.value}`);
                  }
                }}
                className="h-8 max-w-[180px] truncate rounded-md border border-border-subtle bg-surface px-2.5 text-xs font-medium text-primary focus:outline-none focus:ring-2 focus:ring-accent/40 sm:max-w-[260px]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
            )}
            {breadcrumb && (
              <span className="truncate text-xs font-medium text-secondary">/ {breadcrumb}</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="hidden h-8 gap-2 px-2.5 text-xs text-muted sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{tCommon("quickJump")}</span>
              <kbd className="rounded border border-border-subtle bg-elevated px-1 font-mono text-[10px]">
                ⌘K
              </kbd>
            </Button>
            {activeProject && (
              <Badge variant="accent" className="font-mono">
                {activeProject.myRole}
              </Badge>
            )}
            <NotificationBell projectId={activeProjectId} />
            <LanguageSwitcher />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={tCommon("toggleTheme")}
              title={theme === "dark" ? tCommon("switchToLight") : tCommon("switchToDark")}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-6">
          {children}
        </main>
      </div>

      <CommandPalette
        projectId={activeProjectId}
        open={commandOpen}
        onOpenChange={setCommandOpen}
      />
    </div>
  );
}
