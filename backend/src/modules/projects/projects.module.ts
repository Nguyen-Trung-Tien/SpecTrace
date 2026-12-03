import { Module } from "@nestjs/common";
import { ProjectRoleGuard } from "./guards/project-role.guard.js";
import { ProjectsController } from "./projects.controller.js";
import { ProjectsRepository } from "./projects.repository.js";
import { ProjectsService } from "./projects.service.js";

@Module({
  controllers: [ProjectsController],
  providers: [ProjectsRepository, ProjectsService, ProjectRoleGuard],
  exports: [ProjectsRepository, ProjectsService, ProjectRoleGuard],
})
export class ProjectsModule {}
