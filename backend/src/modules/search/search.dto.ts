import { ProjectSearchQuerySchema } from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class ProjectSearchQueryDto extends createZodDto(ProjectSearchQuerySchema) {}
