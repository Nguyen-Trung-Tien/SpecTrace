import { HttpException, type HttpStatus } from "@nestjs/common";
import type { ErrorCode } from "@spectrace/shared";

export class AppException extends HttpException {
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    statusCode: HttpStatus,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super({ code, message, details }, statusCode);
    this.code = code;
    this.details = details;
  }
}
