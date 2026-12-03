import {
  AddProjectMemberSchema,
  CreateProjectSchema,
  UpdateProjectMemberRoleSchema,
  UpdateProjectSchema,
} from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class CreateProjectDto extends createZodDto(CreateProjectSchema) {}
export class UpdateProjectDto extends createZodDto(UpdateProjectSchema) {}
export class AddProjectMemberDto extends createZodDto(AddProjectMemberSchema) {}
export class UpdateProjectMemberRoleDto extends createZodDto(UpdateProjectMemberRoleSchema) {}
