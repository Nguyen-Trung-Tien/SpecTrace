import { ListAuditLogsQuerySchema } from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class ListAuditLogsQueryDto extends createZodDto(ListAuditLogsQuerySchema) {}
