import {
  CompareRequirementVersionsQuerySchema,
  CreateRequirementSchema,
  RequirementListQuerySchema,
  UpdateRequirementSchema,
} from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class RequirementListQueryDto extends createZodDto(RequirementListQuerySchema) {}
export class CreateRequirementDto extends createZodDto(CreateRequirementSchema) {}
export class UpdateRequirementDto extends createZodDto(UpdateRequirementSchema) {}
export class CompareRequirementVersionsQueryDto extends createZodDto(
  CompareRequirementVersionsQuerySchema,
) {}
