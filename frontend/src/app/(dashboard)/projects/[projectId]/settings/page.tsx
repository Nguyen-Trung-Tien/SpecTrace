"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiClientError, apiClient } from "@/lib/api-client";
import {
  AddProjectMemberSchema,
  type ProjectDetail,
  type ProjectMember,
  type ProjectRole,
  ProjectRoleSchema,
  UpdateProjectSchema,
} from "@spectrace/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

export default function ProjectSettingsPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const router = useRouter();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [projectFeedback, setProjectFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<ProjectRole>("QA");
  const [memberFeedback, setMemberFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const {
    data: project,
    isLoading: isProjectLoading,
    isError: isProjectError,
    error: projectError,
  } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiClient.get<ProjectDetail>(`/projects/${projectId}`),
  });

  const { data: members, isLoading: isMembersLoading } = useQuery({
    queryKey: ["project-members", projectId],
    queryFn: () => apiClient.get<ProjectMember[]>(`/projects/${projectId}/members`),
    enabled: Boolean(project),
  });

  useEffect(() => {
    if (project) {
      setName(project.name);
      setDescription(project.description ?? "");
    }
  }, [project]);

  const isAdmin = project?.myRole === "ADMIN";

  const updateProjectMutation = useMutation({
    mutationFn: (payload: { name?: string; description?: string | null }) =>
      apiClient.patch<ProjectDetail>(`/projects/${projectId}`, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      setProjectFeedback({ type: "success", message: "Project details updated." });
    },
    onError: (err) => {
      setProjectFeedback({
        type: "error",
        message: err instanceof ApiClientError ? err.message : "Failed to update project",
      });
    },
  });

  const archiveProjectMutation = useMutation({
    mutationFn: () => apiClient.delete(`/projects/${projectId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.replace("/projects");
    },
    onError: (err) => {
      setProjectFeedback({
        type: "error",
        message: err instanceof ApiClientError ? err.message : "Failed to archive project",
      });
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (payload: { email: string; role: ProjectRole }) =>
      apiClient.post<ProjectMember>(`/projects/${projectId}/members`, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project-members", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      setInviteEmail("");
      setMemberFeedback({ type: "success", message: "Member added to project." });
    },
    onError: (err) => {
      setMemberFeedback({
        type: "error",
        message: err instanceof ApiClientError ? err.message : "Failed to add member",
      });
    },
  });

  const changeRoleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: ProjectRole }) =>
      apiClient.patch<ProjectMember>(`/projects/${projectId}/members/${memberId}`, { role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project-members", projectId] });
      setMemberFeedback({ type: "success", message: "Member role updated." });
    },
    onError: (err) => {
      setMemberFeedback({
        type: "error",
        message: err instanceof ApiClientError ? err.message : "Failed to update member role",
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) =>
      apiClient.delete(`/projects/${projectId}/members/${memberId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project-members", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      setMemberFeedback({ type: "success", message: "Member removed from project." });
    },
    onError: (err) => {
      setMemberFeedback({
        type: "error",
        message: err instanceof ApiClientError ? err.message : "Failed to remove member",
      });
    },
  });

  const handleUpdateProject = (e: FormEvent) => {
    e.preventDefault();
    setProjectFeedback(null);
    const parsed = UpdateProjectSchema.safeParse({
      name,
      description: description.trim() ? description.trim() : null,
    });
    if (!parsed.success) {
      setProjectFeedback({
        type: "error",
        message: parsed.error.issues[0]?.message ?? "Invalid project update",
      });
      return;
    }
    updateProjectMutation.mutate(parsed.data);
  };

  const handleAddMember = (e: FormEvent) => {
    e.preventDefault();
    setMemberFeedback(null);
    const parsed = AddProjectMemberSchema.safeParse({ email: inviteEmail, role: inviteRole });
    if (!parsed.success) {
      setMemberFeedback({
        type: "error",
        message: parsed.error.issues[0]?.message ?? "Invalid member input",
      });
      return;
    }
    addMemberMutation.mutate(parsed.data);
  };

  return (
    <AppShell breadcrumb={project ? `${project.key} / Settings` : "Project Settings"}>
      <div className="mx-auto max-w-4xl space-y-6">
        {isProjectLoading && (
          <div className="h-48 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        )}

        {isProjectError && (
          <Card>
            <CardContent className="p-5 text-sm text-danger">
              {projectError instanceof ApiClientError
                ? projectError.message
                : "Unable to load project details."}
            </CardContent>
          </Card>
        )}

        {project && (
          <>
            {/* Project General Info */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Project Settings</CardTitle>
                    <CardDescription>
                      Workspace prefix <span className="font-mono text-primary">{project.key}</span>{" "}
                      — Your role: <span className="font-mono text-accent">{project.myRole}</span>
                    </CardDescription>
                  </div>
                  {isAdmin && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={archiveProjectMutation.isPending}
                      onClick={() => archiveProjectMutation.mutate()}
                    >
                      Archive Project
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdateProject} className="space-y-4">
                  {projectFeedback && (
                    <div
                      className={
                        projectFeedback.type === "error"
                          ? "rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
                          : "rounded-md border border-success/40 bg-success-bg px-3 py-2 text-xs text-success"
                      }
                    >
                      {projectFeedback.message}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label htmlFor="editName" className="text-xs font-medium text-secondary">
                      Name
                    </label>
                    <Input
                      id="editName"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="editDesc" className="text-xs font-medium text-secondary">
                      Description
                    </label>
                    <Input
                      id="editDesc"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      disabled={!isAdmin}
                    />
                  </div>
                  {isAdmin && (
                    <Button type="submit" disabled={updateProjectMutation.isPending}>
                      {updateProjectMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* Members & RBAC */}
            <Card>
              <CardHeader>
                <CardTitle>Project Members &amp; RBAC</CardTitle>
                <CardDescription>
                  Manage project-scoped roles (ADMIN, BA, QA, DEV, VIEWER).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {memberFeedback && (
                  <div
                    className={
                      memberFeedback.type === "error"
                        ? "rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
                        : "rounded-md border border-success/40 bg-success-bg px-3 py-2 text-xs text-success"
                    }
                  >
                    {memberFeedback.message}
                  </div>
                )}

                {isAdmin && (
                  <form
                    onSubmit={handleAddMember}
                    className="flex flex-col gap-2 rounded-md border border-border-subtle bg-elevated p-3 sm:flex-row"
                  >
                    <Input
                      type="email"
                      placeholder="user@company.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      required
                      className="flex-1 bg-surface"
                    />
                    <select
                      aria-label="Member role"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as ProjectRole)}
                      className="h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs font-medium text-primary"
                    >
                      {ProjectRoleSchema.options.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <Button type="submit" disabled={addMemberMutation.isPending}>
                      <UserPlus className="h-4 w-4" />
                      Add Member
                    </Button>
                  </form>
                )}

                {isMembersLoading ? (
                  <div className="h-24 animate-pulse rounded-md bg-elevated" />
                ) : (
                  <div className="divide-y divide-border-subtle rounded-md border border-border-subtle">
                    {members?.map((member) => (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-primary">
                            {member.fullName}
                          </p>
                          <p className="truncate text-xs text-secondary">{member.email}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          {isAdmin ? (
                            <>
                              <select
                                aria-label={`Role for ${member.email}`}
                                value={member.role}
                                onChange={(e) =>
                                  changeRoleMutation.mutate({
                                    memberId: member.id,
                                    role: e.target.value as ProjectRole,
                                  })
                                }
                                disabled={changeRoleMutation.isPending}
                                className="h-8 rounded-md border border-border-subtle bg-elevated px-2 font-mono text-xs text-primary"
                              >
                                {ProjectRoleSchema.options.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Remove member"
                                disabled={removeMemberMutation.isPending}
                                onClick={() => removeMemberMutation.mutate(member.id)}
                              >
                                <Trash2 className="h-4 w-4 text-danger" />
                              </Button>
                            </>
                          ) : (
                            <Badge variant="neutral" className="font-mono">
                              {member.role}
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
