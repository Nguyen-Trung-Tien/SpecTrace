import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { refreshTokens, users } from "../../database/schema/index.js";

@Injectable()
export class AuthRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async findActiveUserByEmail(email: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        passwordHash: users.passwordHash,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findActiveUserById(userId: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async createUser(
    data: { id: string; email: string; fullName: string; passwordHash: string },
    tx?: DbOrTx,
  ) {
    const executor = tx ?? this.db;
    const [created] = await executor
      .insert(users)
      .values({
        id: data.id,
        email: data.email.toLowerCase(),
        fullName: data.fullName,
        passwordHash: data.passwordHash,
        isActive: true,
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });
    if (!created) {
      throw new Error("Failed to insert user record");
    }
    return created;
  }

  async insertRefreshToken(
    data: {
      id: string;
      userId: string;
      familyId: string;
      tokenHash: string;
      expiresAt: Date;
    },
    tx?: DbOrTx,
  ) {
    const executor = tx ?? this.db;
    const [created] = await executor.insert(refreshTokens).values(data).returning();
    return created;
  }

  async findRefreshTokenByHash(tokenHash: string, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    const rows = await executor
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    return rows[0] ?? null;
  }

  async markRefreshTokenReplaced(
    tokenId: string,
    replacedByTokenId: string,
    revokedAt: Date,
    tx?: DbOrTx,
  ) {
    const executor = tx ?? this.db;
    await executor
      .update(refreshTokens)
      .set({ revokedAt, replacedByTokenId })
      .where(eq(refreshTokens.id, tokenId));
  }

  async revokeRefreshTokenByHash(tokenHash: string, revokedAt: Date, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    await executor
      .update(refreshTokens)
      .set({ revokedAt })
      .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
  }

  async revokeTokenFamily(familyId: string, revokedAt: Date, tx?: DbOrTx) {
    const executor = tx ?? this.db;
    await executor
      .update(refreshTokens)
      .set({ revokedAt })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }
}
