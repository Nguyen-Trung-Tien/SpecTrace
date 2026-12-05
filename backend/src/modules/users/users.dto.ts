import { CreateUserSchema, ListUsersQuerySchema, UpdateUserStatusSchema } from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class CreateUserDto extends createZodDto(CreateUserSchema) {}
export class ListUsersQueryDto extends createZodDto(ListUsersQuerySchema) {}
export class UpdateUserStatusDto extends createZodDto(UpdateUserStatusSchema) {}
