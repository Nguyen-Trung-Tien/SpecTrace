"use client";

import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { Bug, CheckSquare, FileText, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { searchProject } from "../api/search.api";

interface CommandPaletteProps {
  projectId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ projectId, open, onOpenChange }: CommandPaletteProps) {
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
      if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ["project-search", projectId, debouncedQuery],
    queryFn: () => searchProject(projectId ?? "", debouncedQuery),
    enabled: Boolean(open && projectId && debouncedQuery.length > 0),
  });

  if (!open) {
    return null;
  }

  const requirements = results.filter((r) => r.entityType === "REQUIREMENT");
  const testCases = results.filter((r) => r.entityType === "TEST_CASE");
  const bugs = results.filter((r) => r.entityType === "BUG");

  const handleSelect = (link: string) => {
    onOpenChange(false);
    setQuery("");
    router.push(link);
  };

  return (
    <dialog
      open
      aria-label="Command Palette"
      className="fixed inset-0 z-50 m-0 flex h-screen w-screen max-w-none items-start justify-center border-0 bg-black/60 p-0 pt-24 backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") onOpenChange(false);
      }}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Command shouldFilter={false} className="flex flex-col">
          <div className="flex items-center border-b border-border-subtle px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder={
                projectId ? tCommon("commandPalette.placeholder") : tCommon("selectProjectFirst")
              }
              className="h-11 w-full bg-transparent text-sm text-primary placeholder:text-muted focus:outline-none"
            />
            <kbd className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2">
            {!projectId ? (
              <div className="py-6 text-center text-xs text-muted">
                {tCommon("selectProjectFirst")}
              </div>
            ) : debouncedQuery.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted">
                {tCommon("commandPalette.placeholder")}
              </div>
            ) : isFetching ? (
              <div className="py-6 text-center text-xs text-muted">
                {tCommon("commandPalette.searching")}
              </div>
            ) : results.length === 0 ? (
              <Command.Empty className="py-6 text-center text-xs text-muted">
                {tCommon("commandPalette.empty")}
              </Command.Empty>
            ) : (
              <>
                {requirements.length > 0 && (
                  <Command.Group
                    heading={tNav("requirements")}
                    className="px-1 py-1 text-[11px] font-semibold text-muted"
                  >
                    {requirements.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={`${item.code} ${item.title}`}
                        onSelect={() => handleSelect(item.link)}
                        className="mt-1 flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs text-primary aria-selected:bg-hover"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span className="font-mono font-semibold text-accent">{item.code}</span>
                          <span className="truncate">{item.title}</span>
                        </div>
                        <Badge variant="neutral" className="ml-2 shrink-0 text-[10px]">
                          {item.status}
                        </Badge>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {testCases.length > 0 && (
                  <Command.Group
                    heading={tNav("testCases")}
                    className="mt-2 px-1 py-1 text-[11px] font-semibold text-muted"
                  >
                    {testCases.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={`${item.code} ${item.title}`}
                        onSelect={() => handleSelect(item.link)}
                        className="mt-1 flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs text-primary aria-selected:bg-hover"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <CheckSquare className="h-3.5 w-3.5 shrink-0 text-success" />
                          <span className="font-mono font-semibold text-success">{item.code}</span>
                          <span className="truncate">{item.title}</span>
                        </div>
                        <Badge variant="neutral" className="ml-2 shrink-0 text-[10px]">
                          {item.status}
                        </Badge>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {bugs.length > 0 && (
                  <Command.Group
                    heading="Bugs"
                    className="mt-2 px-1 py-1 text-[11px] font-semibold text-muted"
                  >
                    {bugs.map((item) => (
                      <Command.Item
                        key={item.id}
                        value={`${item.code} ${item.title}`}
                        onSelect={() => handleSelect(item.link)}
                        className="mt-1 flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs text-primary aria-selected:bg-hover"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Bug className="h-3.5 w-3.5 shrink-0 text-danger" />
                          <span className="font-mono font-semibold text-danger">{item.code}</span>
                          <span className="truncate">{item.title}</span>
                        </div>
                        <Badge variant="neutral" className="ml-2 shrink-0 text-[10px]">
                          {item.status}
                        </Badge>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </>
            )}
          </Command.List>
        </Command>
      </div>
    </dialog>
  );
}
