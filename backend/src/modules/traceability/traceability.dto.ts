import { TraceabilityExportQuerySchema, TraceabilityQuerySchema } from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class TraceabilityQueryDto extends createZodDto(TraceabilityQuerySchema) {}
export class TraceabilityExportQueryDto extends createZodDto(TraceabilityExportQuerySchema) {}
