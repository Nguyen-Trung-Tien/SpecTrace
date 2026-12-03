import { Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { BugsController } from "./bugs.controller.js";
import { BugsRepository } from "./bugs.repository.js";
import { BugsService } from "./bugs.service.js";

@Module({
  imports: [ProjectsModule],
  controllers: [BugsController],
  providers: [BugsRepository, BugsService],
  exports: [BugsRepository, BugsService],
})
export class BugsModule {}
