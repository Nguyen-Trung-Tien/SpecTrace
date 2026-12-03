import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import type {
  PaginationMeta,
  ReqTestCaseLink,
  TestCaseDetail,
  TestCaseSummary,
} from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import {
  CreateTestCaseDto,
  LinkRequirementDto,
  TestCaseListQueryDto,
  UpdateTestCaseDto,
} from "./test-cases.dto.js";
import { TestCasesService } from "./test-cases.service.js";

@ApiTags("Test Cases")
@ApiBearerAuth()
@UseGuards(ProjectRoleGuard)
@Controller("projects/:projectId/test-cases")
export class TestCasesController {
  constructor(private readonly testCasesService: TestCasesService) {}

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Get()
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "List test cases in a project with filtering and pagination" })
  @ApiResponse({ status: 200, description: "Paginated list of test case summaries" })
  async list(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Query() query: TestCaseListQueryDto,
  ): Promise<{ items: TestCaseSummary[]; pagination: PaginationMeta }> {
    return this.testCasesService.list(projectId, query);
  }

  @Post()
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "Create a new test case with atomic code and ordered steps" })
  @ApiResponse({ status: 201, description: "Test case created" })
  @ApiResponse({ status: 403, description: "Forbidden for current project role" })
  async create(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTestCaseDto,
    @Req() request: FastifyRequest,
  ): Promise<TestCaseDetail> {
    return this.testCasesService.create(projectId, user.id, dto, this.extractMeta(request));
  }

  @Get(":tcId")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "Get test case detail including steps and linked requirements" })
  @ApiResponse({ status: 200, description: "Test case detail" })
  @ApiResponse({ status: 404, description: "Test case not found" })
  async getById(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("tcId", new ParseUUIDPipe()) tcId: string,
  ): Promise<TestCaseDetail> {
    return this.testCasesService.getById(projectId, tcId);
  }

  @Patch(":tcId")
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "Update test case and normalize step ordering (optimistic locking)" })
  @ApiResponse({ status: 200, description: "Test case updated" })
  @ApiResponse({ status: 409, description: "Optimistic locking conflict" })
  async update(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("tcId", new ParseUUIDPipe()) tcId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTestCaseDto,
    @Req() request: FastifyRequest,
  ): Promise<TestCaseDetail> {
    return this.testCasesService.update(projectId, tcId, user.id, dto, this.extractMeta(request));
  }

  @Delete(":tcId")
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "Soft delete a test case" })
  @ApiResponse({ status: 200, description: "Test case soft-deleted" })
  @ApiResponse({ status: 404, description: "Test case not found" })
  async remove(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("tcId", new ParseUUIDPipe()) tcId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ id: string; deleted: true }> {
    return this.testCasesService.softDelete(projectId, tcId, user.id, this.extractMeta(request));
  }

  @Post(":tcId/links")
  @Roles("ADMIN", "BA", "QA")
  @ApiOperation({ summary: "Link a test case to a requirement in the same project" })
  @ApiResponse({ status: 201, description: "Requirement linked" })
  @ApiResponse({ status: 409, description: "Link already exists" })
  async linkRequirement(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("tcId", new ParseUUIDPipe()) tcId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LinkRequirementDto,
    @Req() request: FastifyRequest,
  ): Promise<ReqTestCaseLink> {
    return this.testCasesService.linkRequirement(
      projectId,
      tcId,
      dto.requirementId,
      user.id,
      this.extractMeta(request),
    );
  }

  @Delete(":tcId/links/:reqId")
  @Roles("ADMIN", "BA", "QA")
  @ApiOperation({ summary: "Unlink a requirement from a test case" })
  @ApiResponse({ status: 200, description: "Requirement unlinked" })
  async unlinkRequirement(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("tcId", new ParseUUIDPipe()) tcId: string,
    @Param("reqId", new ParseUUIDPipe()) reqId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ unlinked: true }> {
    return this.testCasesService.unlinkRequirement(
      projectId,
      tcId,
      reqId,
      user.id,
      this.extractMeta(request),
    );
  }

  @Post(":tcId/acknowledge-review")
  @HttpCode(HttpStatus.OK)
  @Roles("ADMIN", "QA")
  @ApiOperation({
    summary: "Acknowledge review (NEEDS_REVIEW -> READY) and sync requirement versions",
  })
  @ApiResponse({ status: 200, description: "Test case marked as READY" })
  @ApiResponse({ status: 422, description: "Test case is not in NEEDS_REVIEW status" })
  async acknowledgeReview(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("tcId", new ParseUUIDPipe()) tcId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<TestCaseDetail> {
    return this.testCasesService.acknowledgeReview(
      projectId,
      tcId,
      user.id,
      this.extractMeta(request),
    );
  }
}
