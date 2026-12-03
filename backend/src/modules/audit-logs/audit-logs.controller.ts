import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@spectrace/shared";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import { ListAuditLogsQueryDto } from "./audit-logs.dto.js";
import { AuditLogsService } from "./audit-logs.service.js";

@ApiTags("Audit Logs")
@ApiBearerAuth()
@Controller("projects/:projectId/audit-logs")
@UseGuards(ProjectRoleGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @Roles(Role.ADMIN, Role.BA, Role.QA, Role.DEV, Role.VIEWER)
  @ApiOperation({ summary: "List project audit logs with pagination and filters" })
  async list(@Param("projectId") projectId: string, @Query() query: ListAuditLogsQueryDto) {
    return this.auditLogsService.listForProject(projectId, query);
  }
}
