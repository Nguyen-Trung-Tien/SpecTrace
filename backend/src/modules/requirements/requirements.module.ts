import { Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { RequirementsController } from "./requirements.controller.js";
import { RequirementsRepository } from "./requirements.repository.js";
import { RequirementsService } from "./requirements.service.js";

@Module({
  imports: [ProjectsModule],
  controllers: [RequirementsController],
  providers: [RequirementsRepository, RequirementsService],
  exports: [RequirementsRepository, RequirementsService],
})
export class RequirementsModule {}
