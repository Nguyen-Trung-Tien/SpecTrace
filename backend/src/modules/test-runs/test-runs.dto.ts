import {
  CompleteTestRunSchema,
  CreateTestRunSchema,
  RecordTestResultSchema,
  TestRunListQuerySchema,
  UpdateTestRunSchema,
} from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class TestRunListQueryDto extends createZodDto(TestRunListQuerySchema) {}
export class CreateTestRunDto extends createZodDto(CreateTestRunSchema) {}
export class UpdateTestRunDto extends createZodDto(UpdateTestRunSchema) {}
export class CompleteTestRunDto extends createZodDto(CompleteTestRunSchema) {}
export class RecordTestResultDto extends createZodDto(RecordTestResultSchema) {}
