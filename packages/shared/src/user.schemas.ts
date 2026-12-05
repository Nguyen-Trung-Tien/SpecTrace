import { z } from "zod";
import { ProjectRoleSchema } from "./enums.js";

export const CreateUserSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  projectId: z.string().uuid().optional(),
  role: ProjectRoleSchema.optional(),
});
export type CreateUserRequest = z.infer<typeof CreateUserSchema>;

export const ListUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(200).optional(),
  isActive: z.enum(["true", "false"]).optional(),
});
export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

export const UpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
});
export type UpdateUserStatusRequest = z.infer<typeof UpdateUserStatusSchema>;

export const AdminUserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>;
