import { ListNotificationsQuerySchema } from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class ListNotificationsQueryDto extends createZodDto(ListNotificationsQuerySchema) {}
