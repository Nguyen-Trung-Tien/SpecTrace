import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { AuthTokenResponse, UserProfile } from "@spectrace/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Public } from "../../common/decorators/public.decorator.js";
import type { BackendEnv } from "../../config/env.schema.js";
import { LoginDto, RegisterDto } from "./auth.dto.js";
import { AuthService } from "./auth.service.js";

const REFRESH_COOKIE_NAME = "spectrace_refresh";
const REFRESH_COOKIE_PATH = "/api/v1/auth";

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService<BackendEnv, true>,
  ) {}

  private setRefreshCookie(reply: FastifyReply, token: string, expiresAt: Date): void {
    const secure = this.configService.get("COOKIE_SECURE", { infer: true });
    reply.setCookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: REFRESH_COOKIE_PATH,
      secure,
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(reply: FastifyReply): void {
    const secure = this.configService.get("COOKIE_SECURE", { infer: true });
    reply.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      path: REFRESH_COOKIE_PATH,
      secure,
    });
  }

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Public()
  @Post("register")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Register a new user account" })
  @ApiResponse({ status: 201, description: "Account created and authenticated" })
  @ApiResponse({ status: 409, description: "Email already exists" })
  async register(
    @Body() dto: RegisterDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AuthTokenResponse> {
    const result = await this.authService.register(dto, this.extractMeta(request));
    this.setRefreshCookie(reply, result.refreshToken, result.refreshExpiresAt);
    return result.payload;
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Authenticate with email and password" })
  @ApiResponse({ status: 200, description: "Authenticated with access token and refresh cookie" })
  @ApiResponse({ status: 401, description: "Invalid credentials" })
  async login(
    @Body() dto: LoginDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AuthTokenResponse> {
    const result = await this.authService.login(dto, this.extractMeta(request));
    this.setRefreshCookie(reply, result.refreshToken, result.refreshExpiresAt);
    return result.payload;
  }

  @Public()
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Rotate refresh token cookie and issue a new access token" })
  @ApiResponse({ status: 200, description: "Token rotated successfully" })
  @ApiResponse({ status: 401, description: "Invalid, expired, or reused refresh token" })
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AuthTokenResponse> {
    const rawRefreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    const result = await this.authService.refresh(rawRefreshToken);
    this.setRefreshCookie(reply, result.refreshToken, result.refreshExpiresAt);
    return result.payload;
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Revoke current refresh token and clear cookie" })
  @ApiResponse({ status: 200, description: "Logged out successfully" })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ loggedOut: true }> {
    const rawRefreshToken = request.cookies?.[REFRESH_COOKIE_NAME];
    const result = await this.authService.logout(
      user.id,
      rawRefreshToken,
      this.extractMeta(request),
    );
    this.clearRefreshCookie(reply);
    return result;
  }

  @Get("me")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current authenticated user profile" })
  @ApiResponse({ status: 200, description: "User profile" })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<UserProfile> {
    return this.authService.getMe(user.id);
  }
}
