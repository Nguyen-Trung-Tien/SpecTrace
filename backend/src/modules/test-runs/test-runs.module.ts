import { Module } from "@nestjs/common";
import { ProjectsModule } from "../projects/projects.module.js";
import { TestRunsController } from "./test-runs.controller.js";
import { TestRunsRepository } from "./test-runs.repository.js";
import { TestRunsService } from "./test-runs.service.js";

@Module({
  imports: [ProjectsModule],
  controllers: [TestRunsController],
  providers: [TestRunsRepository, TestRunsService],
  exports: [TestRunsRepository, TestRunsService],
})
export class TestRunsModule {}
