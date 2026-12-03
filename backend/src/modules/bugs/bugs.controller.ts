import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  type BugDetail,
  type BugSummary,
  ErrorCode,
  type PaginationMeta,
  type ProjectRole,
} from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { AppException } from "../../common/exceptions/app.exception.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import {
  BugListQueryDto,
  CreateBugDto,
  CreateBugFromResultDto,
  TransitionBugDto,
  UpdateBugDto,
} from "./bugs.dto.js";
import { BugsService } from "./bugs.service.js";

type RequestWithRole = FastifyRequest & {
  projectRole?: ProjectRole;
};

@ApiTags("Bugs")
@ApiBearerAuth()
@UseGuards(ProjectRoleGuard)
@Controller("projects/:projectId")
export class BugsController {
  constructor(private readonly bugsService: BugsService) {}

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Get("bugs")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "List bugs in a project for Table and Kanban views" })
  @ApiResponse({ status: 200, description: "Paginated list of bug summaries" })
  async list(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Query() query: BugListQueryDto,
  ): Promise<{ items: BugSummary[]; pagination: PaginationMeta }> {
    return this.bugsService.list(projectId, query);
  }

  @Post("bugs")
  @Roles("ADMIN", "BA", "QA", "DEV")
  @ApiOperation({ summary: "Create a standalone bug with atomic SPC-BUG-XXX code" })
  @ApiResponse({ status: 201, description: "Bug created" })
  async create(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBugDto,
    @Req() request: FastifyRequest,
  ): Promise<BugDetail> {
    return this.bugsService.create(projectId, user.id, dto, this.extractMeta(request));
  }

  @Post("test-results/:resultId/create-bug")
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "1-Click create bug from a FAIL test result inheriting snapshot steps" })
  @ApiResponse({ status: 201, description: "Bug created from test result" })
  @ApiResponse({ status: 422, description: "Test result is not FAIL" })
  async createFromResult(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("resultId", new ParseUUIDPipe()) resultId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBugFromResultDto,
    @Req() request: FastifyRequest,
  ): Promise<BugDetail> {
    return this.bugsService.createFromTestResult(
      projectId,
      resultId,
      user.id,
      dto,
      this.extractMeta(request),
    );
  }

  @Get("bugs/:bugId")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "Get bug detail with traceability links" })
  @ApiResponse({ status: 200, description: "Bug detail" })
  @ApiResponse({ status: 404, description: "Bug not found" })
  async getById(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("bugId", new ParseUUIDPipe()) bugId: string,
  ): Promise<BugDetail> {
    return this.bugsService.getById(projectId, bugId);
  }

  @Patch("bugs/:bugId")
  @Roles("ADMIN", "QA", "DEV")
  @ApiOperation({ summary: "Update bug fields or assignee with optimistic locking" })
  @ApiResponse({ status: 200, description: "Bug updated" })
  @ApiResponse({ status: 409, description: "Optimistic locking conflict" })
  async update(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("bugId", new ParseUUIDPipe()) bugId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateBugDto,
    @Req() request: FastifyRequest,
  ): Promise<BugDetail> {
    return this.bugsService.update(projectId, bugId, user.id, dto, this.extractMeta(request));
  }

  @Patch("bugs/:bugId/transition")
  @Roles("ADMIN", "BA", "QA", "DEV")
  @ApiOperation({ summary: "Transition bug status validating ALLOWED_BUG_TRANSITIONS and RBAC" })
  @ApiResponse({ status: 200, description: "Bug status transitioned" })
  @ApiResponse({ status: 403, description: "Role forbidden for this transition" })
  @ApiResponse({ status: 409, description: "Optimistic locking conflict" })
  @ApiResponse({ status: 422, description: "Invalid state machine transition" })
  async transition(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("bugId", new ParseUUIDPipe()) bugId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TransitionBugDto,
    @Req() request: RequestWithRole,
  ): Promise<BugDetail> {
    const role = request.projectRole;
    if (!role) {
      throw new AppException(
        ErrorCode.PROJECT_ACCESS_DENIED,
        HttpStatus.FORBIDDEN,
        "Project role could not be resolved",
      );
    }
    return this.bugsService.transition(
      projectId,
      bugId,
      user.id,
      role,
      dto,
      this.extractMeta(request),
    );
  }

  @Delete("bugs/:bugId")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Soft-delete a bug" })
  @ApiResponse({ status: 200, description: "Bug soft-deleted" })
  async softDelete(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("bugId", new ParseUUIDPipe()) bugId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ deleted: true; id: string }> {
    return this.bugsService.softDelete(projectId, bugId, user.id, this.extractMeta(request));
  }
}
