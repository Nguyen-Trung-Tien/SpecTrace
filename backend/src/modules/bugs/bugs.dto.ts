import {
  BugListQuerySchema,
  CreateBugFromResultSchema,
  CreateBugSchema,
  TransitionBugSchema,
  UpdateBugSchema,
} from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class BugListQueryDto extends createZodDto(BugListQuerySchema) {}
export class CreateBugDto extends createZodDto(CreateBugSchema) {}
export class CreateBugFromResultDto extends createZodDto(CreateBugFromResultSchema) {}
export class UpdateBugDto extends createZodDto(UpdateBugSchema) {}
export class TransitionBugDto extends createZodDto(TransitionBugSchema) {}
