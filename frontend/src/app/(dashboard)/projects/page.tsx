"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { CreateProjectSchema, type ProjectDetail, type ProjectSummary } from "@spectrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Settings, Users } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: projects,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.get<ProjectSummary[]>("/projects"),
  });

  const createMutation = useMutation({
    mutationFn: (payload: { key: string; name: string; description?: string }) =>
      apiClient.post<ProjectDetail>("/projects", payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      setDialogOpen(false);
      setKey("");
      setName("");
      setDescription("");
      setFormError(null);
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : "Failed to create project");
    },
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = CreateProjectSchema.safeParse({
      key,
      name,
      description: description.trim() ? description.trim() : undefined,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid project input");
      return;
    }
    createMutation.mutate({
      key: parsed.data.key,
      name: parsed.data.name,
      ...(parsed.data.description ? { description: parsed.data.description } : {}),
    });
  };

  return (
    <AppShell breadcrumb="Projects">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-primary">Projects</h1>
            <p className="mt-1 text-sm text-secondary">
              Select a workspace or create a new project to manage RBAC members.
            </p>
          </div>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <FolderPlus className="h-4 w-4" />
                New Project
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Project</DialogTitle>
                <DialogDescription>
                  You will be automatically assigned as the project ADMIN.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4">
                {formError && (
                  <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
                    {formError}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label htmlFor="projectKey" className="text-xs font-medium text-secondary">
                    Project Key (e.g. SPC, PAY)
                  </label>
                  <Input
                    id="projectKey"
                    placeholder="SPC"
                    value={key}
                    onChange={(e) => setKey(e.target.value.toUpperCase())}
                    maxLength={10}
                    required
                    className="font-mono uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="projectName" className="text-xs font-medium text-secondary">
                    Project Name
                  </label>
                  <Input
                    id="projectName"
                    placeholder="SpecTrace Core"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="projectDesc" className="text-xs font-medium text-secondary">
                    Description (optional)
                  </label>
                  <Input
                    id="projectDesc"
                    placeholder="Short description of the workspace"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? "Creating..." : "Create Project"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-lg border border-border-subtle bg-surface"
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {isError && (
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <p className="text-sm text-danger">
                {error instanceof ApiClientError ? error.message : "Failed to load projects"}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Empty State */}
        {!isLoading && !isError && projects?.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm font-medium text-primary">No projects yet</p>
              <p className="mt-1 text-xs text-secondary">
                Create your first project or ask a Project Admin to invite you.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Project Grid */}
        {!isLoading && !isError && projects && projects.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((project) => (
              <Card key={project.id} className="transition-colors hover:border-border-strong">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-accent-subtle px-2 py-0.5 font-mono text-xs font-medium text-accent">
                      {project.key}
                    </span>
                    <Badge variant="neutral" className="font-mono">
                      {project.myRole}
                    </Badge>
                  </div>
                  <CardTitle className="pt-2">{project.name}</CardTitle>
                  <CardDescription className="line-clamp-2">
                    {project.description ?? "No description provided."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between border-t border-border-subtle pt-3">
                  <span className="flex items-center gap-1.5 text-xs text-secondary">
                    <Users className="h-3.5 w-3.5" />
                    {project.memberCount} {project.memberCount === 1 ? "member" : "members"}
                  </span>
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/projects/${project.id}/settings`}>
                      <Settings className="h-3.5 w-3.5" />
                      Manage &amp; RBAC
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
