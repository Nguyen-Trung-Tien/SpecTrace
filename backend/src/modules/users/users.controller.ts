import { Body, Controller, Get, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { AdminUserSummary, PaginationMeta } from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { CreateUserDto, ListUsersQueryDto, UpdateUserStatusDto } from "./users.dto.js";
import { UsersService } from "./users.service.js";

@ApiTags("Users")
@ApiBearerAuth()
@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Get()
  @ApiOperation({ summary: "List system users (requires ADMIN role in at least one project)" })
  @ApiResponse({ status: 200, description: "Paginated user list" })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListUsersQueryDto,
  ): Promise<{ items: AdminUserSummary[]; pagination: PaginationMeta }> {
    return this.usersService.listUsers(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: "Create a new user account and optionally add to a project" })
  @ApiResponse({ status: 201, description: "User created" })
  @ApiResponse({ status: 409, description: "Email already exists" })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateUserDto,
    @Req() request: FastifyRequest,
  ): Promise<AdminUserSummary> {
    return this.usersService.createUser(user.id, dto, this.extractMeta(request));
  }

  @Patch(":userId/status")
  @ApiOperation({ summary: "Enable or disable a user account" })
  @ApiResponse({ status: 200, description: "User status updated" })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("userId") userId: string,
    @Body() dto: UpdateUserStatusDto,
  ): Promise<AdminUserSummary> {
    return this.usersService.updateUserStatus(user.id, userId, dto);
  }
}
