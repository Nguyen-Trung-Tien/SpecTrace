import { z } from "zod";

export const ProjectSearchEntityTypeSchema = z.enum(["REQUIREMENT", "TEST_CASE", "BUG"]);
export type ProjectSearchEntityType = z.infer<typeof ProjectSearchEntityTypeSchema>;

export const ProjectSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(20).default(15),
});
export type ProjectSearchQuery = z.infer<typeof ProjectSearchQuerySchema>;

export const ProjectSearchItemSchema = z.object({
  entityType: ProjectSearchEntityTypeSchema,
  id: z.string().uuid(),
  code: z.string(),
  title: z.string(),
  status: z.string(),
  link: z.string(),
});
export type ProjectSearchItem = z.infer<typeof ProjectSearchItemSchema>;
