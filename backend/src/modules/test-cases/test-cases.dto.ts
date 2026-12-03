import {
  CreateTestCaseSchema,
  LinkRequirementSchema,
  TestCaseListQuerySchema,
  UpdateTestCaseSchema,
} from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class TestCaseListQueryDto extends createZodDto(TestCaseListQuerySchema) {}
export class CreateTestCaseDto extends createZodDto(CreateTestCaseSchema) {}
export class UpdateTestCaseDto extends createZodDto(UpdateTestCaseSchema) {}
export class LinkRequirementDto extends createZodDto(LinkRequirementSchema) {}
