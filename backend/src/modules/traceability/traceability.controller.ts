import { Controller, Get, Header, Param, Query, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@spectrace/shared";
import type { FastifyReply } from "fastify";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import { TraceabilityExportQueryDto, TraceabilityQueryDto } from "./traceability.dto.js";
import { TraceabilityService } from "./traceability.service.js";

@ApiTags("Traceability & Dashboard")
@ApiBearerAuth()
@Controller("projects/:projectId")
@UseGuards(ProjectRoleGuard)
export class TraceabilityController {
  constructor(private readonly traceabilityService: TraceabilityService) {}

  @Get("traceability")
  @Roles(Role.ADMIN, Role.BA, Role.QA, Role.DEV, Role.VIEWER)
  @ApiOperation({ summary: "Get Requirement Traceability Matrix (RTM)" })
  async getMatrix(@Param("projectId") projectId: string, @Query() query: TraceabilityQueryDto) {
    return this.traceabilityService.getMatrix(projectId, query);
  }

  @Get("traceability/export")
  @Roles(Role.ADMIN, Role.BA, Role.QA, Role.DEV, Role.VIEWER)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @ApiOperation({ summary: "Export filtered Traceability Matrix as formula-safe UTF-8 BOM CSV" })
  async exportCsv(
    @Param("projectId") projectId: string,
    @Query() query: TraceabilityExportQueryDto,
    @Res() reply: FastifyReply,
  ): Promise<FastifyReply> {
    const csv = await this.traceabilityService.exportCsv(projectId, query);
    return reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header(
        "Content-Disposition",
        `attachment; filename="spectrace-rtm-${projectId.slice(0, 8)}.csv"`,
      )
      .send(csv);
  }

  @Get("dashboard/metrics")
  @Roles(Role.ADMIN, Role.BA, Role.QA, Role.DEV, Role.VIEWER)
  @ApiOperation({ summary: "Get project quality dashboard KPIs and chart datasets" })
  async getDashboardMetrics(@Param("projectId") projectId: string) {
    return this.traceabilityService.getDashboardMetrics(projectId);
  }
}
