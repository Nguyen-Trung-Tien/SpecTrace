import { LoginRequestSchema, RegisterRequestSchema } from "@spectrace/shared";
import { createZodDto } from "nestjs-zod";

export class RegisterDto extends createZodDto(RegisterRequestSchema) {}
export class LoginDto extends createZodDto(LoginRequestSchema) {}
