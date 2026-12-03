"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRequirementsList } from "@/features/requirements/hooks/use-requirements";
import { useTranslateError } from "@/lib/i18n-helpers";
import { Link2, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useLinkRequirement } from "../hooks/use-test-cases";

interface LinkRequirementModalProps {
  projectId: string;
  tcId: string;
  alreadyLinkedIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LinkRequirementModal({
  projectId,
  tcId,
  alreadyLinkedIds,
  open,
  onOpenChange,
}: LinkRequirementModalProps) {
  const t = useTranslations("testCases");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const [search, setSearch] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkMutation = useLinkRequirement(projectId, tcId);

  const { data, isLoading } = useRequirementsList(projectId, {
    page: 1,
    limit: 20,
    q: search || undefined,
  });

  const handleLink = async (requirementId: string) => {
    setLinkError(null);
    try {
      await linkMutation.mutateAsync(requirementId);
      onOpenChange(false);
    } catch (err) {
      setLinkError(translateError(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("linkRequirement")}</DialogTitle>
          <DialogDescription>{t("selectRequirement")}</DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-3">
          {linkError && (
            <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
              {linkError}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tCommon("search")}
              className="pl-8"
            />
          </div>

          <div className="max-h-64 divide-y divide-border-subtle overflow-y-auto rounded-md border border-border-subtle bg-canvas">
            {isLoading ? (
              <div className="p-4 text-center text-xs text-muted">{tCommon("loading")}</div>
            ) : !data || data.items.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted">{tCommon("none")}</div>
            ) : (
              data.items.map((req) => {
                const isLinked = alreadyLinkedIds.includes(req.id);
                return (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-accent">{req.code}</span>
                      <span className="ml-2 text-primary">{req.title}</span>
                      <Badge variant="neutral" className="ml-2">
                        v{req.version}
                      </Badge>
                    </div>
                    <Button
                      size="sm"
                      variant={isLinked ? "ghost" : "outline"}
                      disabled={isLinked || linkMutation.isPending}
                      onClick={() => handleLink(req.id)}
                    >
                      <Link2 className="mr-1 h-3.5 w-3.5" />
                      {isLinked ? "✓" : t("linkRequirement")}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
