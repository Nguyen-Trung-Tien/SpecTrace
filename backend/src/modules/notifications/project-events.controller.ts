import { Controller, Get, Param, Req, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@spectrace/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  type AuthenticatedUser,
  CurrentUser,
} from "../../common/decorators/current-user.decorator.js";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import { SseBrokerService } from "./sse-broker.service.js";

@ApiTags("Project Events (SSE)")
@ApiBearerAuth()
@Controller("projects/:projectId/events")
@UseGuards(ProjectRoleGuard)
export class ProjectEventsController {
  constructor(private readonly sseBroker: SseBrokerService) {}

  @Get()
  @Roles(Role.ADMIN, Role.BA, Role.QA, Role.DEV, Role.VIEWER)
  @ApiOperation({ summary: "Subscribe to realtime Server-Sent Events for a project" })
  stream(
    @Param("projectId") projectId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): void {
    this.sseBroker.subscribe(projectId, user.id, req, reply);
  }
}
