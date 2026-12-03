import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { type ApiErrorResponse, ErrorCode } from "@spectrace/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ZodValidationException } from "nestjs-zod";
import { AppException } from "../exceptions/app.exception.js";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<FastifyRequest>();
    const reply = ctx.getResponse<FastifyReply>();
    const requestId = String(request.id ?? "");
    const timestamp = new Date().toISOString();
    const isProduction = process.env.NODE_ENV === "production";

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = ErrorCode.COMMON_INTERNAL_ERROR;
    let message = "Internal server error";
    let details: Record<string, unknown> | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof ZodValidationException) {
      status = HttpStatus.BAD_REQUEST;
      code = ErrorCode.COMMON_VALIDATION_ERROR;
      message = "Validation failed";
      const zodError = exception.getZodError();
      details = {
        issues: zodError.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();

      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        code = ErrorCode.COMMON_RATE_LIMITED;
        message = "Too many requests. Please try again later.";
      } else if (status === HttpStatus.UNAUTHORIZED) {
        code = ErrorCode.AUTH_UNAUTHORIZED;
        message =
          typeof response === "string"
            ? response
            : (((response as Record<string, unknown>).message as string) ?? "Unauthorized");
      } else {
        code = ErrorCode.COMMON_VALIDATION_ERROR;
        if (typeof response === "string") {
          message = response;
        } else if (typeof response === "object" && response !== null) {
          const respObj = response as Record<string, unknown>;
          message =
            typeof respObj.message === "string"
              ? respObj.message
              : Array.isArray(respObj.message)
                ? respObj.message.join("; ")
                : exception.message;
        }
      }
    } else {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(
        { err, requestId, path: request.url, method: request.method },
        "Unhandled exception",
      );
      if (!isProduction) {
        message = err.message;
      }
    }

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      meta: {
        requestId,
        timestamp,
      },
    };

    void reply.status(status).send(body);
  }
}
