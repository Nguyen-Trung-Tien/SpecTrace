import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { ErrorCode } from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import type { AuthenticatedUser } from "../../../common/decorators/current-user.decorator.js";
import { IS_PUBLIC_KEY } from "../../../common/decorators/public.decorator.js";
import { AppException } from "../../../common/exceptions/app.exception.js";

interface JwtPayload {
  sub: string;
  email: string;
  fullName: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<FastifyRequest & { user?: AuthenticatedUser }>();
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "Missing or invalid Authorization header",
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "Missing access token",
      );
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
      request.user = {
        id: payload.sub,
        email: payload.email,
        fullName: payload.fullName,
      };
      return true;
    } catch {
      throw new AppException(
        ErrorCode.AUTH_TOKEN_EXPIRED,
        HttpStatus.UNAUTHORIZED,
        "Access token is invalid or expired",
      );
    }
  }
}
