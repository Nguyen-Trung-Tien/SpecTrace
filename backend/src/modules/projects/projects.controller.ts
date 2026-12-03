import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { ProjectDetail, ProjectMember, ProjectSummary } from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "./guards/project-role.guard.js";
import {
  AddProjectMemberDto,
  CreateProjectDto,
  UpdateProjectDto,
  UpdateProjectMemberRoleDto,
} from "./projects.dto.js";
import { ProjectsService } from "./projects.service.js";

@ApiTags("Projects")
@ApiBearerAuth()
@Controller("projects")
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  private extractMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent:
        typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"] : null,
    };
  }

  @Get()
  @ApiOperation({ summary: "List projects the authenticated user belongs to" })
  @ApiResponse({ status: 200, description: "List of project summaries" })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<ProjectSummary[]> {
    return this.projectsService.listForUser(user.id);
  }

  @Post()
  @ApiOperation({ summary: "Create a new project and assign creator as ADMIN" })
  @ApiResponse({ status: 201, description: "Project created" })
  @ApiResponse({ status: 409, description: "Project key already exists" })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProjectDto,
    @Req() request: FastifyRequest,
  ): Promise<ProjectDetail> {
    return this.projectsService.create(user.id, dto, this.extractMeta(request));
  }

  @Get(":projectId")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "Get project detail" })
  @ApiResponse({ status: 200, description: "Project detail" })
  @ApiResponse({ status: 403, description: "Not a member of this project" })
  @ApiResponse({ status: 404, description: "Project not found" })
  async getById(
    @Param("projectId") projectId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProjectDetail> {
    return this.projectsService.getById(projectId, user.id);
  }

  @Patch(":projectId")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Update project name or description (ADMIN only)" })
  @ApiResponse({ status: 200, description: "Project updated" })
  @ApiResponse({ status: 403, description: "Forbidden role" })
  async update(
    @Param("projectId") projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProjectDto,
    @Req() request: FastifyRequest,
  ): Promise<ProjectDetail> {
    return this.projectsService.update(projectId, user.id, dto, this.extractMeta(request));
  }

  @Delete(":projectId")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Soft-delete (archive) a project (ADMIN only)" })
  @ApiResponse({ status: 200, description: "Project archived" })
  async remove(
    @Param("projectId") projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ deleted: true; id: string }> {
    return this.projectsService.softDelete(projectId, user.id, this.extractMeta(request));
  }

  @Get(":projectId/members")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN", "BA", "QA", "DEV", "VIEWER")
  @ApiOperation({ summary: "List project members and their roles" })
  @ApiResponse({ status: 200, description: "Member list" })
  async listMembers(@Param("projectId") projectId: string): Promise<ProjectMember[]> {
    return this.projectsService.listMembers(projectId);
  }

  @Post(":projectId/members")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Add an existing user to the project (ADMIN only)" })
  @ApiResponse({ status: 201, description: "Member added" })
  @ApiResponse({ status: 404, description: "User email not found" })
  @ApiResponse({ status: 409, description: "User is already a member" })
  async addMember(
    @Param("projectId") projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddProjectMemberDto,
    @Req() request: FastifyRequest,
  ): Promise<ProjectMember> {
    return this.projectsService.addMember(projectId, user.id, dto, this.extractMeta(request));
  }

  @Patch(":projectId/members/:memberId")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Change a project member role (ADMIN only)" })
  @ApiResponse({ status: 200, description: "Member role updated" })
  @ApiResponse({ status: 409, description: "Cannot demote the last ADMIN" })
  async updateMemberRole(
    @Param("projectId") projectId: string,
    @Param("memberId") memberId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProjectMemberRoleDto,
    @Req() request: FastifyRequest,
  ): Promise<ProjectMember> {
    return this.projectsService.updateMemberRole(
      projectId,
      memberId,
      user.id,
      dto,
      this.extractMeta(request),
    );
  }

  @Delete(":projectId/members/:memberId")
  @UseGuards(ProjectRoleGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Remove a member from the project (ADMIN only)" })
  @ApiResponse({ status: 200, description: "Member removed" })
  @ApiResponse({ status: 409, description: "Cannot remove the last ADMIN" })
  async removeMember(
    @Param("projectId") projectId: string,
    @Param("memberId") memberId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
  ): Promise<{ removed: true; id: string }> {
    return this.projectsService.removeMember(
      projectId,
      memberId,
      user.id,
      this.extractMeta(request),
    );
  }
}
