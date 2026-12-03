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
  TestResultItem,
  TestRunDetail,
  TestRunSummary,
} from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import {
  CompleteTestRunDto,
  CreateTestRunDto,
  RecordTestResultDto,
  TestRunListQueryDto,
  UpdateTestRunDto,
} from "./test-runs.dto.js";
import { TestRunsService } from "./test-runs.service.js";

@ApiTags("Test Runs")
@ApiBearerAuth()
@UseGuards(ProjectRoleGuard)
@Controller("projects/:projectId")
export class TestRunsController {
  constructor(private readonly testRunsService: TestRunsService) {}

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Get("test-runs")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "List test runs in a project with pass/fail summary counts" })
  @ApiResponse({ status: 200, description: "Paginated list of test run summaries" })
  async list(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Query() query: TestRunListQueryDto,
  ): Promise<{ items: TestRunSummary[]; pagination: PaginationMeta }> {
    return this.testRunsService.list(projectId, query);
  }

  @Post("test-runs")
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "Create a test run and freeze test case snapshots" })
  @ApiResponse({ status: 201, description: "Test run created" })
  @ApiResponse({ status: 422, description: "No valid non-deprecated test cases selected" })
  async create(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTestRunDto,
    @Req() request: FastifyRequest,
  ): Promise<TestRunDetail> {
    return this.testRunsService.create(projectId, user.id, dto, this.extractMeta(request));
  }

  @Get("test-runs/:runId")
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "Get test run detail including frozen test results" })
  @ApiResponse({ status: 200, description: "Test run detail" })
  @ApiResponse({ status: 404, description: "Test run not found" })
  async getById(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("runId", new ParseUUIDPipe()) runId: string,
  ): Promise<TestRunDetail> {
    return this.testRunsService.getById(projectId, runId);
  }

  @Patch("test-runs/:runId")
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "Update test run metadata while not closed" })
  @ApiResponse({ status: 200, description: "Test run updated" })
  @ApiResponse({ status: 409, description: "Test run already closed" })
  async update(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("runId", new ParseUUIDPipe()) runId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTestRunDto,
    @Req() request: FastifyRequest,
  ): Promise<TestRunDetail> {
    return this.testRunsService.update(projectId, runId, user.id, dto, this.extractMeta(request));
  }

  @Post("test-runs/:runId/complete")
  @HttpCode(HttpStatus.OK)
  @Roles("ADMIN", "QA")
  @ApiOperation({ summary: "Complete or abort a test run" })
  @ApiResponse({ status: 200, description: "Test run closed" })
  @ApiResponse({ status: 409, description: "Test run already closed" })
  async complete(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("runId", new ParseUUIDPipe()) runId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CompleteTestRunDto,
    @Req() request: FastifyRequest,
  ): Promise<TestRunDetail> {
    return this.testRunsService.complete(projectId, runId, user.id, dto, this.extractMeta(request));
  }

  @Delete("test-runs/:runId")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Soft-delete a test run" })
  @ApiResponse({ status: 200, description: "Test run soft-deleted" })
  async softDelete(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("runId", new ParseUUIDPipe()) runId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ deleted: true; id: string }> {
    return this.testRunsService.softDelete(projectId, runId, user.id, this.extractMeta(request));
  }

  @Patch("test-results/:resultId")
  @Roles("ADMIN", "QA")
  @ApiOperation({
    summary: "Record test result execution (PASS/FAIL/BLOCKED/SKIPPED) and freeze steps_snapshot",
  })
  @ApiResponse({ status: 200, description: "Test result recorded" })
  @ApiResponse({ status: 409, description: "Test run already closed" })
  async recordResult(
    @Param("projectId", new ParseUUIDPipe()) projectId: string,
    @Param("resultId", new ParseUUIDPipe()) resultId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordTestResultDto,
    @Req() request: FastifyRequest,
  ): Promise<TestResultItem> {
    return this.testRunsService.recordResult(
      projectId,
      resultId,
      user.id,
      dto,
      this.extractMeta(request),
    );
  }
}
