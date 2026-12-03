import { z } from "zod";
import { ProjectRoleSchema } from "./enums.js";

export const ProjectKeyRegex = /^[A-Z][A-Z0-9]{1,9}$/;

export const CreateProjectSchema = z.object({
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      ProjectKeyRegex,
      "Project key must be 2-10 uppercase alphanumeric characters starting with a letter",
    ),
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).nullable().optional(),
});
export type CreateProjectRequest = z.infer<typeof CreateProjectSchema>;

export const UpdateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: "At least one field (name or description) must be provided",
  });
export type UpdateProjectRequest = z.infer<typeof UpdateProjectSchema>;

export const AddProjectMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  role: ProjectRoleSchema,
});
export type AddProjectMemberRequest = z.infer<typeof AddProjectMemberSchema>;

export const UpdateProjectMemberRoleSchema = z.object({
  role: ProjectRoleSchema,
});
export type UpdateProjectMemberRoleRequest = z.infer<typeof UpdateProjectMemberRoleSchema>;

export const ProjectSummarySchema = z.object({
  id: z.string().uuid(),
  key: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  myRole: ProjectRoleSchema,
  memberCount: z.number().int().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ProjectSummary = z.infer<typeof ProjectSummarySchema>;

export const ProjectMemberSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  role: ProjectRoleSchema,
  joinedAt: z.string().datetime(),
});
export type ProjectMember = z.infer<typeof ProjectMemberSchema>;

export const ProjectDetailSchema = ProjectSummarySchema.extend({
  createdBy: z.string().uuid(),
});
export type ProjectDetail = z.infer<typeof ProjectDetailSchema>;
