import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type {
  PaginationMeta,
  RequirementDetail,
  RequirementSummary,
  RequirementVersion,
  RequirementVersionCompare,
} from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import {
  CompareRequirementVersionsQueryDto,
  CreateRequirementDto,
  RequirementListQueryDto,
  UpdateRequirementDto,
} from "./requirements.dto.js";
import { RequirementsService } from "./requirements.service.js";

@ApiTags("Requirements")
@ApiBearerAuth()
@UseGuards(ProjectRoleGuard)
@Controller("projects/:projectId/requirements")
export class RequirementsController {
  constructor(private readonly requirementsService: RequirementsService) {}

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Get()
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "List requirements in a project with filtering and pagination" })
  @ApiResponse({ status: 200, description: "Paginated list of requirement summaries" })
  async list(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Query() query: RequirementListQueryDto,
  ): Promise<{ items: RequirementSummary[]; pagination: PaginationMeta }> {
    return this.requirementsService.list(projectId, query);
  }

  @Post()
  @Roles("ADMIN", "BA")
  @ApiOperation({ summary: "Create a new requirement with atomic code and v1 snapshot" })
  @ApiResponse({ status: 201, description: "Requirement created" })
  @ApiResponse({ status: 403, description: "Forbidden for current project role" })
  async create(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRequirementDto,
    @Req() request: FastifyRequest,
  ): Promise<RequirementDetail> {
    return this.requirementsService.create(projectId, user.id, dto, this.extractMeta(request));
  }

  @Get(":reqId")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "Get requirement detail including linked test cases" })
  @ApiResponse({ status: 200, description: "Requirement detail" })
  @ApiResponse({ status: 404, description: "Requirement not found" })
  async getById(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("reqId", new ParseUUIDPipe()) reqId: string,
  ): Promise<RequirementDetail> {
    return this.requirementsService.getById(projectId, reqId);
  }

  @Patch(":reqId")
  @Roles("ADMIN", "BA")
  @ApiOperation({
    summary:
      "Update requirement (optimistic lock; content change bumps version & flags test cases)",
  })
  @ApiResponse({ status: 200, description: "Requirement updated" })
  @ApiResponse({ status: 409, description: "Optimistic locking version conflict" })
  async update(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("reqId", new ParseUUIDPipe()) reqId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateRequirementDto,
    @Req() request: FastifyRequest,
  ): Promise<RequirementDetail> {
    return this.requirementsService.update(
      projectId,
      reqId,
      user.id,
      dto,
      this.extractMeta(request),
    );
  }

  @Delete(":reqId")
  @Roles("ADMIN", "BA")
  @ApiOperation({ summary: "Soft delete a requirement" })
  @ApiResponse({ status: 200, description: "Requirement soft-deleted" })
  @ApiResponse({ status: 404, description: "Requirement not found" })
  async remove(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("reqId", new ParseUUIDPipe()) reqId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ id: string; deleted: true }> {
    return this.requirementsService.softDelete(
      projectId,
      reqId,
      user.id,
      this.extractMeta(request),
    );
  }

  @Get(":reqId/versions")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "List immutable version snapshots of a requirement" })
  @ApiResponse({ status: 200, description: "Version snapshots ordered newest first" })
  async listVersions(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("reqId", new ParseUUIDPipe()) reqId: string,
  ): Promise<RequirementVersion[]> {
    return this.requirementsService.listVersions(projectId, reqId);
  }

  @Get(":reqId/versions/compare")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "Compare two version snapshots of a requirement" })
  @ApiResponse({ status: 200, description: "Both snapshots and field change flags" })
  @ApiResponse({ status: 404, description: "Requirement or version snapshot not found" })
  async compareVersions(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("reqId", new ParseUUIDPipe()) reqId: string,
    @Query() query: CompareRequirementVersionsQueryDto,
  ): Promise<RequirementVersionCompare> {
    return this.requirementsService.compareVersions(projectId, reqId, query);
  }
}
