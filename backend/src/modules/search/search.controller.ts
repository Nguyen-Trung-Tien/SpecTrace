import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@spectrace/shared";
import { Roles } from "../../common/decorators/roles.decorator.js";
import { ProjectRoleGuard } from "../projects/guards/project-role.guard.js";
import { ProjectSearchQueryDto } from "./search.dto.js";
import { SearchRepository } from "./search.repository.js";

@ApiTags("Search")
@ApiBearerAuth()
@Controller("projects/:projectId/search")
@UseGuards(ProjectRoleGuard)
export class SearchController {
  constructor(private readonly searchRepository: SearchRepository) {}

  @Get()
  @Roles(Role.ADMIN, Role.BA, Role.QA, Role.DEV, Role.VIEWER)
  @ApiOperation({ summary: "Fast project-wide search for Command Palette (pg_trgm + B-Tree code)" })
  async search(@Param("projectId") projectId: string, @Query() query: ProjectSearchQueryDto) {
    return this.searchRepository.searchProjectEntities(projectId, query.q, query.limit);
  }
}
