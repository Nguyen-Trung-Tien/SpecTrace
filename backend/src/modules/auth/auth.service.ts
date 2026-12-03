import { createHash, randomBytes } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  type AuthTokenResponse,
  ErrorCode,
  type LoginRequest,
  type RegisterRequest,
  type UserProfile,
} from "@spectrace/shared";
import argon2 from "argon2";
import { uuidv7 } from "uuidv7";
import { AppException } from "../../common/exceptions/app.exception.js";
import type { BackendEnv } from "../../config/env.schema.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { AuthRepository } from "./auth.repository.js";

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuthResultWithCookie {
  payload: AuthTokenResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 900; // 15m

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<BackendEnv, true>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private hashToken(rawToken: string): string {
    return createHash("sha256").update(rawToken).digest("hex");
  }

  private generateRawRefreshToken(): string {
    return randomBytes(48).toString("base64url");
  }

  private getRefreshExpiryDate(): Date {
    const days = this.configService.get("REFRESH_TOKEN_EXPIRES_DAYS", { infer: true });
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private async signAccessToken(user: {
    id: string;
    email: string;
    fullName: string;
  }): Promise<string> {
    return this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
    });
  }

  private toUserProfile(user: {
    id: string;
    email: string;
    fullName: string;
    isActive: boolean;
    createdAt: Date;
  }): UserProfile {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };
  }

  async register(dto: RegisterRequest, meta: RequestMeta): Promise<AuthResultWithCookie> {
    const existing = await this.authRepository.findActiveUserByEmail(dto.email);
    if (existing) {
      throw new AppException(
        ErrorCode.AUTH_EMAIL_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
        "An account with this email already exists",
      );
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const userId = uuidv7();
    const tokenId = uuidv7();
    const familyId = uuidv7();
    const rawRefreshToken = this.generateRawRefreshToken();
    const tokenHash = this.hashToken(rawRefreshToken);
    const refreshExpiresAt = this.getRefreshExpiryDate();

    const createdUser = await this.db.transaction(async (tx) => {
      const user = await this.authRepository.createUser(
        {
          id: userId,
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
        },
        tx,
      );

      await this.authRepository.insertRefreshToken(
        {
          id: tokenId,
          userId: user.id,
          familyId,
          tokenHash,
          expiresAt: refreshExpiresAt,
        },
        tx,
      );

      await this.auditLogsService.record(tx, {
        actorId: user.id,
        entityType: "USER",
        entityId: user.id,
        action: "CREATE",
        diffJson: { email: user.email },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return user;
    });

    const accessToken = await this.signAccessToken(createdUser);
    return {
      payload: {
        accessToken,
        expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
        user: this.toUserProfile(createdUser),
      },
      refreshToken: rawRefreshToken,
      refreshExpiresAt,
    };
  }

  async login(dto: LoginRequest, meta: RequestMeta): Promise<AuthResultWithCookie> {
    const user = await this.authRepository.findActiveUserByEmail(dto.email);
    if (!user) {
      throw new AppException(
        ErrorCode.AUTH_INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        "Invalid email or password",
      );
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      throw new AppException(
        ErrorCode.AUTH_INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        "Invalid email or password",
      );
    }

    if (!user.isActive) {
      throw new AppException(
        ErrorCode.AUTH_ACCOUNT_DISABLED,
        HttpStatus.FORBIDDEN,
        "Account is disabled",
      );
    }

    const tokenId = uuidv7();
    const familyId = uuidv7();
    const rawRefreshToken = this.generateRawRefreshToken();
    const tokenHash = this.hashToken(rawRefreshToken);
    const refreshExpiresAt = this.getRefreshExpiryDate();

    await this.db.transaction(async (tx) => {
      await this.authRepository.insertRefreshToken(
        {
          id: tokenId,
          userId: user.id,
          familyId,
          tokenHash,
          expiresAt: refreshExpiresAt,
        },
        tx,
      );

      await this.auditLogsService.record(tx, {
        actorId: user.id,
        entityType: "USER",
        entityId: user.id,
        action: "LOGIN",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    const accessToken = await this.signAccessToken(user);
    return {
      payload: {
        accessToken,
        expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
        user: this.toUserProfile(user),
      },
      refreshToken: rawRefreshToken,
      refreshExpiresAt,
    };
  }

  async refresh(rawRefreshToken: string | undefined): Promise<AuthResultWithCookie> {
    if (!rawRefreshToken) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "Refresh token is missing",
      );
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existingToken = await this.authRepository.findRefreshTokenByHash(tokenHash);
    if (!existingToken) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "Invalid refresh token",
      );
    }

    const now = new Date();
    if (existingToken.revokedAt !== null) {
      // Reuse detection: revoke entire token family immediately
      await this.authRepository.revokeTokenFamily(existingToken.familyId, now);
      throw new AppException(
        ErrorCode.AUTH_TOKEN_REUSED,
        HttpStatus.UNAUTHORIZED,
        "Refresh token reuse detected. All sessions in this family have been revoked.",
      );
    }

    if (existingToken.expiresAt.getTime() <= now.getTime()) {
      throw new AppException(
        ErrorCode.AUTH_TOKEN_EXPIRED,
        HttpStatus.UNAUTHORIZED,
        "Refresh token has expired",
      );
    }

    const user = await this.authRepository.findActiveUserById(existingToken.userId);
    if (!user) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "User account not found",
      );
    }
    if (!user.isActive) {
      throw new AppException(
        ErrorCode.AUTH_ACCOUNT_DISABLED,
        HttpStatus.FORBIDDEN,
        "Account is disabled",
      );
    }

    const newTokenId = uuidv7();
    const newRawRefreshToken = this.generateRawRefreshToken();
    const newTokenHash = this.hashToken(newRawRefreshToken);
    const refreshExpiresAt = this.getRefreshExpiryDate();

    await this.db.transaction(async (tx) => {
      await this.authRepository.insertRefreshToken(
        {
          id: newTokenId,
          userId: user.id,
          familyId: existingToken.familyId,
          tokenHash: newTokenHash,
          expiresAt: refreshExpiresAt,
        },
        tx,
      );

      await this.authRepository.markRefreshTokenReplaced(existingToken.id, newTokenId, now, tx);
    });

    const accessToken = await this.signAccessToken(user);
    return {
      payload: {
        accessToken,
        expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
        user: this.toUserProfile(user),
      },
      refreshToken: newRawRefreshToken,
      refreshExpiresAt,
    };
  }

  async logout(
    userId: string,
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
  ): Promise<{ loggedOut: true }> {
    const now = new Date();
    await this.db.transaction(async (tx) => {
      if (rawRefreshToken) {
        const tokenHash = this.hashToken(rawRefreshToken);
        await this.authRepository.revokeRefreshTokenByHash(tokenHash, now, tx);
      }
      await this.auditLogsService.record(tx, {
        actorId: userId,
        entityType: "USER",
        entityId: userId,
        action: "LOGOUT",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return { loggedOut: true };
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.authRepository.findActiveUserById(userId);
    if (!user) {
      throw new AppException(
        ErrorCode.AUTH_UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        "User account not found",
      );
    }
    return this.toUserProfile(user);
  }
}
